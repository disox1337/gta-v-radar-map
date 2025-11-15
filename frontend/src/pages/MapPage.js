import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { TransformWrapper, TransformComponent } from "react-zoom-pan-pinch";
import { Plus, User, LogOut, Shield, MapPin, X, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useNavigate } from "react-router-dom";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function MapPage() {
  const [user, setUser] = useState(null);
  const [radars, setRadars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showNotWhitelistedError, setShowNotWhitelistedError] = useState(false);
  const [clickPosition, setClickPosition] = useState(null);
  const [radarName, setRadarName] = useState("");
  const [radarImage, setRadarImage] = useState(null);
  const [mapImage, setMapImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [isAddingMode, setIsAddingMode] = useState(false);
  const mapRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    checkAuth();
    fetchRadars();
    
    // Check for auth errors
    const urlParams = new URLSearchParams(window.location.search);
    const error = urlParams.get('error');
    if (error === 'not_whitelisted') {
      setShowNotWhitelistedError(true);
      window.history.replaceState({}, document.title, "/");
    } else if (urlParams.get('auth') === 'success') {
      toast.success("Connexion réussie !");
      window.history.replaceState({}, document.title, "/");
    }
  }, []);

  const checkAuth = async () => {
    try {
      const response = await axios.get(`${API}/auth/me`);
      setUser(response.data);
    } catch (error) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const fetchRadars = async () => {
    try {
      const response = await axios.get(`${API}/radars`);
      setRadars(response.data);
    } catch (error) {
      console.error("Error fetching radars:", error);
    }
  };

  const handleLogin = async () => {
    try {
      const response = await axios.get(`${API}/auth/discord/login`);
      window.location.href = response.data.url;
    } catch (error) {
      toast.error("Erreur lors de la connexion");
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post(`${API}/auth/logout`);
      setUser(null);
      toast.success("Déconnexion réussie");
    } catch (error) {
      toast.error("Erreur lors de la déconnexion");
    }
  };

  const handleMapClick = (e) => {
    if (!isAddingMode || !user) return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    setClickPosition({ x, y });
    setShowAddModal(true);
    setIsAddingMode(false);
  };

  const handleAddRadar = async () => {
    if (!radarName || !radarImage || !mapImage || !clickPosition) {
      toast.error("Veuillez remplir tous les champs");
      return;
    }

    setSubmitting(true);
    
    try {
      const formData = new FormData();
      formData.append("name", radarName);
      formData.append("x", clickPosition.x);
      formData.append("y", clickPosition.y);
      formData.append("radar_image", radarImage);
      formData.append("map_image", mapImage);

      await axios.post(`${API}/radars`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      toast.success(
        user.role === "admin" 
          ? "Radar ajouté avec succès !" 
          : "Suggestion envoyée ! En attente d'approbation."
      );
      
      setShowAddModal(false);
      setRadarName("");
      setRadarImage(null);
      setMapImage(null);
      setClickPosition(null);
      
      if (user.role === "admin") {
        fetchRadars();
      }
    } catch (error) {
      toast.error("Erreur lors de l'ajout du radar");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-purple-900 via-gray-900 to-black">
        <Loader2 className="w-8 h-8 animate-spin text-purple-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-gray-900 to-black">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/80 backdrop-blur-md border-b border-purple-500/20">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img 
              src="https://customer-assets.emergentagent.com/job_gtavradarmap/artifacts/7dy269zf_images.jpg" 
              alt="Logo" 
              className="h-10 w-10 rounded-lg"
            />
            <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              GTA V Radar Map
            </h1>
          </div>
          
          <div className="flex items-center gap-3">
            {user ? (
              <>
                {user.role === "admin" && (
                  <Button 
                    onClick={() => navigate("/admin")} 
                    variant="outline" 
                    className="border-purple-500/50 hover:bg-purple-500/10"
                    data-testid="admin-panel-button"
                  >
                    <Shield className="w-4 h-4 mr-2" />
                    Admin
                  </Button>
                )}
                <Button 
                  onClick={() => setIsAddingMode(!isAddingMode)}
                  className={`${
                    isAddingMode 
                      ? "bg-pink-600 hover:bg-pink-700" 
                      : "bg-purple-600 hover:bg-purple-700"
                  }`}
                  data-testid="add-radar-button"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  {isAddingMode ? "Annuler" : "Ajouter un radar"}
                </Button>
                <div className="flex items-center gap-2 px-3 py-2 bg-purple-500/10 rounded-lg border border-purple-500/30">
                  <User className="w-4 h-4 text-purple-400" />
                  <span className="text-sm text-purple-300">{user.username}</span>
                </div>
                <Button 
                  onClick={handleLogout} 
                  variant="ghost" 
                  size="icon"
                  className="hover:bg-red-500/10 hover:text-red-400"
                  data-testid="logout-button"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </>
            ) : (
              <Button 
                onClick={handleLogin}
                className="bg-purple-600 hover:bg-purple-700"
                data-testid="discord-login-button"
              >
                Se connecter avec Discord
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Map Container */}
      <div className="pt-20 h-screen relative">
        {isAddingMode && (
          <div className="absolute top-24 left-1/2 transform -translate-x-1/2 z-40 bg-purple-600 text-white px-6 py-3 rounded-lg shadow-lg animate-pulse">
            <MapPin className="w-4 h-4 inline mr-2" />
            Cliquez sur la carte pour placer un radar
          </div>
        )}
        
        {/* Blur overlay if not authenticated */}
        {!user && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-lg">
            <div className="text-center space-y-6 px-8">
              <div className="bg-gradient-to-br from-purple-600 to-pink-600 p-1 rounded-2xl inline-block">
                <div className="bg-gray-900 px-12 py-8 rounded-2xl">
                  <h2 className="text-3xl font-bold text-white mb-4">Accès restreint</h2>
                  <p className="text-purple-300 mb-6">Connectez-vous avec Discord pour accéder à la carte</p>
                  <Button 
                    onClick={handleLogin}
                    className="bg-purple-600 hover:bg-purple-700 text-lg px-8 py-6"
                    data-testid="login-overlay-button"
                  >
                    Se connecter avec Discord
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
        
        <TransformWrapper
          initialScale={1}
          minScale={0.5}
          maxScale={5}
          limitToBounds={false}
          disabled={!user}
        >
          <TransformComponent
            wrapperStyle={{
              width: "100%",
              height: "calc(100vh - 80px)",
            }}
          >
            <div 
              ref={mapRef}
              className="relative"
              style={{ cursor: isAddingMode ? 'crosshair' : 'grab' }}
              onClick={handleMapClick}
            >
              <img
                src="https://customer-assets.emergentagent.com/job_70894abe-879b-4b21-ba9c-efc228bad1c8/artifacts/rf7jazk9_1200px-Map_gta_V_with_ZIP_code.png"
                alt="GTA V Map"
                className="w-full h-auto"
                draggable={false}
              />
              
              {/* Radar Pins */}
              {radars.map((radar) => (
                <div
                  key={radar.id}
                  className="absolute transform -translate-x-1/2 -translate-y-full cursor-pointer group"
                  style={{
                    left: `${radar.x}%`,
                    top: `${radar.y}%`,
                  }}
                >
                  <MapPin className="w-8 h-8 text-red-500 drop-shadow-lg group-hover:scale-110 transition-transform" fill="red" />
                  <div className="absolute bottom-full mb-2 left-1/2 transform -translate-x-1/2 bg-black/90 text-white px-3 py-2 rounded-lg text-sm whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    {radar.name}
                  </div>
                </div>
              ))}
            </div>
          </TransformComponent>
        </TransformWrapper>
      </div>

      {/* Add Radar Modal */}
      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="bg-gray-900 border-purple-500/30 text-white" data-testid="add-radar-modal">
          <DialogHeader>
            <DialogTitle className="text-purple-400">
              {user?.role === "admin" ? "Ajouter un radar" : "Suggérer un radar"}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="radarName" className="text-purple-300">Nom du radar</Label>
              <Input
                id="radarName"
                value={radarName}
                onChange={(e) => setRadarName(e.target.value)}
                placeholder="Ex: Radar Autoroute Nord"
                className="bg-gray-800 border-purple-500/30 text-white"
                data-testid="radar-name-input"
              />
            </div>
            
            <div>
              <Label htmlFor="radarImage" className="text-purple-300">Photo du radar in-game</Label>
              <div className="mt-2">
                <label htmlFor="radarImage" className="flex items-center justify-center w-full px-4 py-3 bg-gray-800 border-2 border-dashed border-purple-500/30 rounded-lg cursor-pointer hover:bg-gray-700 transition">
                  <Upload className="w-5 h-5 mr-2 text-purple-400" />
                  <span className="text-sm text-purple-300">
                    {radarImage ? radarImage.name : "Choisir une image"}
                  </span>
                </label>
                <input
                  id="radarImage"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setRadarImage(e.target.files[0])}
                  className="hidden"
                  data-testid="radar-image-input"
                />
              </div>
            </div>
            
            <div>
              <Label htmlFor="mapImage" className="text-purple-300">Photo de la position sur la map</Label>
              <div className="mt-2">
                <label htmlFor="mapImage" className="flex items-center justify-center w-full px-4 py-3 bg-gray-800 border-2 border-dashed border-purple-500/30 rounded-lg cursor-pointer hover:bg-gray-700 transition">
                  <Upload className="w-5 h-5 mr-2 text-purple-400" />
                  <span className="text-sm text-purple-300">
                    {mapImage ? mapImage.name : "Choisir une image"}
                  </span>
                </label>
                <input
                  id="mapImage"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setMapImage(e.target.files[0])}
                  className="hidden"
                  data-testid="map-image-input"
                />
              </div>
            </div>
          </div>
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowAddModal(false)}
              className="border-purple-500/30 hover:bg-purple-500/10"
              data-testid="cancel-add-radar"
            >
              Annuler
            </Button>
            <Button 
              onClick={handleAddRadar} 
              disabled={submitting}
              className="bg-purple-600 hover:bg-purple-700"
              data-testid="submit-radar-button"
            >
              {submitting ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Envoi...</>
              ) : (
                user?.role === "admin" ? "Ajouter" : "Soumettre"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Not Whitelisted Error Dialog */}
      <Dialog open={showNotWhitelistedError} onOpenChange={setShowNotWhitelistedError}>
        <DialogContent className="bg-gray-900 border-red-500/30 text-white" data-testid="not-whitelisted-modal">
          <DialogHeader>
            <DialogTitle className="text-red-400 text-xl">Accès refusé</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <p className="text-gray-300">
              Vous n'êtes pas dans la whitelist et ne pouvez pas accéder à cette application.
            </p>
            <p className="text-gray-300">
              Pour obtenir l'accès, veuillez contacter l'administrateur :
            </p>
            <div className="bg-purple-900/30 border border-purple-500/30 rounded-lg p-4">
              <p className="text-purple-300 font-semibold">richusr</p>
              <p className="text-gray-400 text-sm">Discord ID: 765363417975488552</p>
            </div>
          </div>
          
          <DialogFooter>
            <Button 
              onClick={() => setShowNotWhitelistedError(false)}
              className="bg-red-600 hover:bg-red-700"
              data-testid="close-error-modal"
            >
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 right-0 bg-black/80 backdrop-blur-md border-t border-purple-500/20 py-2 px-4 text-center text-sm text-purple-300">
        Créé par <span className="font-semibold text-purple-400">richusr</span> (Discord: 765363417975488552)
      </footer>
    </div>
  );
}

export default MapPage;
