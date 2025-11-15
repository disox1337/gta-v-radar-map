from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form, Request
from fastapi.responses import RedirectResponse, JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import httpx
from jose import jwt, JWTError
import secrets
import shutil


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Configuration
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

SECRET_KEY = os.environ.get('SECRET_KEY', secrets.token_urlsafe(32))
ALGORITHM = "HS256"

# Discord OAuth
DISCORD_CLIENT_ID = os.environ.get('DISCORD_CLIENT_ID')
DISCORD_CLIENT_SECRET = os.environ.get('DISCORD_CLIENT_SECRET')
DISCORD_REDIRECT_URI = os.environ.get('DISCORD_REDIRECT_URI')
FRONTEND_URL = os.environ.get('FRONTEND_URL')
ADMIN_DISCORD_ID = "765363417975488552"

# Create the main app without a prefix
app = FastAPI()

# Add session middleware for OAuth state
app.add_middleware(
    SessionMiddleware,
    secret_key=SECRET_KEY,
    max_age=3600
)

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Create uploads directory
UPLOADS_DIR = ROOT_DIR / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)


# Define Models
class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    discord_id: str
    username: str
    avatar: Optional[str] = None
    discriminator: Optional[str] = None
    role: str = "user"  # admin or user
    whitelisted: bool = False
    active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Radar(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    x: float
    y: float
    radar_image: str  # Image du radar in-game
    map_image: str  # Image de la pose sur la map
    status: str = "pending"  # pending, approved, rejected
    created_by: str  # discord_id
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class RadarCreate(BaseModel):
    name: str
    x: float
    y: float


class WhitelistAdd(BaseModel):
    discord_id: str


# Helper functions
def create_access_token(data: dict):
    to_encode = data.copy()
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


async def get_current_user(request: Request) -> User:
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        discord_id = payload.get("discord_id")
        if discord_id is None:
            raise HTTPException(status_code=401, detail="Invalid authentication")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid authentication")
    
    user_doc = await db.users.find_one({"discord_id": discord_id}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="User not found")
    
    user = User(**user_doc)
    if not user.active:
        raise HTTPException(status_code=403, detail="Account disabled")
    if not user.whitelisted:
        raise HTTPException(status_code=403, detail="Not whitelisted")
    
    return user


async def get_admin_user(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


# Auth routes
@api_router.get("/auth/discord/login")
async def discord_login(request: Request):
    state = secrets.token_urlsafe(16)
    request.session["oauth_state"] = state
    
    discord_auth_url = (
        f"https://discord.com/api/oauth2/authorize?"
        f"client_id={DISCORD_CLIENT_ID}&"
        f"redirect_uri={DISCORD_REDIRECT_URI}&"
        f"response_type=code&"
        f"scope=identify&"
        f"state={state}"
    )
    
    return {"url": discord_auth_url}


@api_router.get("/auth/discord/callback")
async def discord_callback(code: str, state: str, request: Request):
    # Verify state
    stored_state = request.session.get("oauth_state")
    if not stored_state or stored_state != state:
        raise HTTPException(status_code=400, detail="Invalid state")
    
    # Exchange code for access token
    async with httpx.AsyncClient() as client:
        token_response = await client.post(
            "https://discord.com/api/oauth2/token",
            data={
                "client_id": DISCORD_CLIENT_ID,
                "client_secret": DISCORD_CLIENT_SECRET,
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": DISCORD_REDIRECT_URI,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"}
        )
        
        if token_response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to get access token")
        
        token_data = token_response.json()
        access_token = token_data["access_token"]
        
        # Get user info
        user_response = await client.get(
            "https://discord.com/api/users/@me",
            headers={"Authorization": f"Bearer {access_token}"}
        )
        
        if user_response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to get user info")
        
        discord_user = user_response.json()
    
    discord_id = discord_user["id"]
    username = discord_user["username"]
    avatar = discord_user.get("avatar")
    discriminator = discord_user.get("discriminator")
    
    # Check if user exists
    user_doc = await db.users.find_one({"discord_id": discord_id}, {"_id": 0})
    
    if user_doc:
        user = User(**user_doc)
        # Update user info
        await db.users.update_one(
            {"discord_id": discord_id},
            {"$set": {
                "username": username,
                "avatar": avatar,
                "discriminator": discriminator
            }}
        )
    else:
        # Create new user
        is_admin = discord_id == ADMIN_DISCORD_ID
        user = User(
            discord_id=discord_id,
            username=username,
            avatar=avatar,
            discriminator=discriminator,
            role="admin" if is_admin else "user",
            whitelisted=is_admin,  # Admin is auto-whitelisted
            active=True
        )
        
        user_dict = user.model_dump()
        user_dict['created_at'] = user_dict['created_at'].isoformat()
        await db.users.insert_one(user_dict)
    
    # Check if user is whitelisted
    if not user.whitelisted:
        # Redirect to not whitelisted page
        response = RedirectResponse(url=f"{FRONTEND_URL}/?error=not_whitelisted")
        return response
    
    # Create JWT token
    jwt_token = create_access_token({"discord_id": discord_id})
    
    # Redirect to frontend with token
    response = RedirectResponse(url=f"{FRONTEND_URL}/?auth=success")
    response.set_cookie(
        key="access_token",
        value=jwt_token,
        httponly=True,
        max_age=86400 * 30,  # 30 days
        samesite="lax"
    )
    
    return response


@api_router.get("/auth/me")
async def get_me(user: User = Depends(get_current_user)):
    return user


@api_router.post("/auth/logout")
async def logout():
    response = JSONResponse(content={"message": "Logged out"})
    response.delete_cookie("access_token")
    return response


# Radar routes
@api_router.post("/radars")
async def create_radar(
    name: str = Form(...),
    x: float = Form(...),
    y: float = Form(...),
    radar_image: UploadFile = File(...),
    map_image: UploadFile = File(...),
    user: User = Depends(get_current_user)
):
    # Save images
    radar_img_filename = f"{uuid.uuid4()}_{radar_image.filename}"
    map_img_filename = f"{uuid.uuid4()}_{map_image.filename}"
    
    radar_img_path = UPLOADS_DIR / radar_img_filename
    map_img_path = UPLOADS_DIR / map_img_filename
    
    with open(radar_img_path, "wb") as f:
        shutil.copyfileobj(radar_image.file, f)
    
    with open(map_img_path, "wb") as f:
        shutil.copyfileobj(map_image.file, f)
    
    # Create radar
    radar = Radar(
        name=name,
        x=x,
        y=y,
        radar_image=radar_img_filename,
        map_image=map_img_filename,
        status="approved" if user.role == "admin" else "pending",
        created_by=user.discord_id
    )
    
    radar_dict = radar.model_dump()
    radar_dict['created_at'] = radar_dict['created_at'].isoformat()
    
    await db.radars.insert_one(radar_dict)
    
    return radar


@api_router.get("/radars", response_model=List[Radar])
async def get_radars():
    # Get all approved radars (public endpoint)
    radars = await db.radars.find({"status": "approved"}, {"_id": 0}).to_list(1000)
    
    for radar in radars:
        if isinstance(radar['created_at'], str):
            radar['created_at'] = datetime.fromisoformat(radar['created_at'])
    
    return radars


@api_router.get("/admin/radars", response_model=List[Radar])
async def get_all_radars_admin(admin: User = Depends(get_admin_user)):
    # Get all approved radars for admin
    radars = await db.radars.find({"status": "approved"}, {"_id": 0}).to_list(1000)
    
    for radar in radars:
        if isinstance(radar['created_at'], str):
            radar['created_at'] = datetime.fromisoformat(radar['created_at'])
    
    return radars


@api_router.get("/radars/suggestions", response_model=List[Radar])
async def get_suggestions(admin: User = Depends(get_admin_user)):
    # Get all pending suggestions (admin only)
    radars = await db.radars.find({"status": "pending"}, {"_id": 0}).to_list(1000)
    
    for radar in radars:
        if isinstance(radar['created_at'], str):
            radar['created_at'] = datetime.fromisoformat(radar['created_at'])
    
    return radars


@api_router.patch("/radars/{radar_id}/approve")
async def approve_radar(radar_id: str, admin: User = Depends(get_admin_user)):
    result = await db.radars.update_one(
        {"id": radar_id},
        {"$set": {"status": "approved"}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Radar not found")
    
    return {"message": "Radar approved"}


@api_router.patch("/radars/{radar_id}/reject")
async def reject_radar(radar_id: str, admin: User = Depends(get_admin_user)):
    result = await db.radars.update_one(
        {"id": radar_id},
        {"$set": {"status": "rejected"}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Radar not found")
    
    return {"message": "Radar rejected"}


@api_router.delete("/radars/{radar_id}")
async def delete_radar(radar_id: str, admin: User = Depends(get_admin_user)):
    # Get radar to delete images
    radar_doc = await db.radars.find_one({"id": radar_id}, {"_id": 0})
    if not radar_doc:
        raise HTTPException(status_code=404, detail="Radar not found")
    
    # Delete images
    radar_img_path = UPLOADS_DIR / radar_doc['radar_image']
    map_img_path = UPLOADS_DIR / radar_doc['map_image']
    
    if radar_img_path.exists():
        radar_img_path.unlink()
    if map_img_path.exists():
        map_img_path.unlink()
    
    # Delete radar
    result = await db.radars.delete_one({"id": radar_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Radar not found")
    
    return {"message": "Radar deleted"}


# Admin routes
@api_router.get("/admin/users", response_model=List[User])
async def get_users(admin: User = Depends(get_admin_user)):
    users = await db.users.find({}, {"_id": 0}).to_list(1000)
    
    for user in users:
        if isinstance(user['created_at'], str):
            user['created_at'] = datetime.fromisoformat(user['created_at'])
    
    return users


@api_router.post("/admin/users/whitelist")
async def add_to_whitelist(data: WhitelistAdd, admin: User = Depends(get_admin_user)):
    # Check if user exists
    user_doc = await db.users.find_one({"discord_id": data.discord_id}, {"_id": 0})
    
    if user_doc:
        # User exists, just whitelist them
        result = await db.users.update_one(
            {"discord_id": data.discord_id},
            {"$set": {"whitelisted": True}}
        )
        return {"message": "Utilisateur ajouté à la whitelist"}
    else:
        # User doesn't exist, create a placeholder account
        new_user = User(
            discord_id=data.discord_id,
            username=f"User_{data.discord_id[:8]}",
            role="user",
            whitelisted=True,
            active=True
        )
        
        user_dict = new_user.model_dump()
        user_dict['created_at'] = user_dict['created_at'].isoformat()
        await db.users.insert_one(user_dict)
        
        return {"message": "Utilisateur créé et ajouté à la whitelist"}


@api_router.delete("/admin/users/{discord_id}")
async def delete_user(discord_id: str, admin: User = Depends(get_admin_user)):
    # Prevent admin from deleting themselves
    if discord_id == ADMIN_DISCORD_ID:
        raise HTTPException(status_code=403, detail="Cannot delete admin account")
    
    # Delete user
    result = await db.users.delete_one({"discord_id": discord_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"message": "User deleted successfully"}


# Include the router in the main app
app.include_router(api_router)

# Add CORS middleware first
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static files - mount after CORS
from fastapi.staticfiles import StaticFiles
app.mount("/api/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
