import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle, XCircle, Trash2, UserPlus, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function AdminPage() {
  const [user, setUser] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [users, setUsers] = useState([]);
  const [approvedRadars, setApprovedRadars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRadar, setSelectedRadar] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [newDiscordId, setNewDiscordId] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const response = await axios.get(`${API}/auth/me`);
      if (response.data.role !== "admin") {
        toast.error("Accès refusé");
        navigate("/");
        return;
      }
      setUser(response.data);
      fetchSuggestions();
      fetchUsers();
      fetchApprovedRadars();
    } catch (error) {
      toast.error("Non authentifié");
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  const fetchSuggestions = async () => {
    try {
      const response = await axios.get(`${API}/radars/suggestions`);
      setSuggestions(response.data);
    } catch (error) {
      console.error("Error fetching suggestions:", error);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${API}/admin/users`);
      setUsers(response.data);
    } catch (error) {
      console.error("Error fetching users:", error);
    }
  };

  const fetchApprovedRadars = async () => {
    try {
      const response = await axios.get(`${API}/admin/radars`);
      setApprovedRadars(response.data);
    } catch (error) {
      console.error("Error fetching approved radars:", error);
    }
  };

  const handleApprove = async (radarId) => {
    try {
      await axios.patch(`${API}/radars/${radarId}/approve`);
      toast.success("Radar approuvé !");
      fetchSuggestions();
      fetchApprovedRadars();
    } catch (error) {
      toast.error("Erreur lors de l'approbation");
    }
  };

  const handleReject = async (radarId) => {
    try {
      await axios.patch(`${API}/radars/${radarId}/reject`);
      toast.success("Radar rejeté");
      fetchSuggestions();
    } catch (error) {
      toast.error("Erreur lors du rejet");
    }
  };

  const handleDelete = async (radarId, isApproved = false) => {
    if (!window.confirm("Êtes-vous sûr de vouloir supprimer ce radar ?")) return;
    
    try {
      await axios.delete(`${API}/radars/${radarId}`);
      toast.success("Radar supprimé");
      fetchSuggestions();
      if (isApproved) {
        fetchApprovedRadars();
      }
    } catch (error) {
      toast.error("Erreur lors de la suppression");
    }
  };

  const handleAddWhitelist = async () => {
    if (!newDiscordId) {
      toast.error("Veuillez entrer un Discord ID");
      return;
    }

    try {
      const response = await axios.post(`${API}/admin/users/whitelist`, { discord_id: newDiscordId });
      toast.success(response.data.message);
      setNewDiscordId("");
      fetchUsers();
    } catch (error) {
      toast.error("Erreur lors de l'ajout à la whitelist");
    }
  };

  const handleDeleteUser = async (discordId) => {
    if (!window.confirm("Êtes-vous sûr de vouloir supprimer cet utilisateur ?")) return;
    
    try {
      await axios.delete(`${API}/admin/users/${discordId}`);
      toast.success("Utilisateur supprimé");
      fetchUsers();
    } catch (error) {
      if (error.response?.status === 403) {
        toast.error("Impossible de supprimer le compte admin");
      } else {
        toast.error("Erreur lors de la suppression");
      }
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
      <header className="bg-black/80 backdrop-blur-md border-b border-purple-500/20">
        <div className="container mx-auto px-4 py-4">
          <Button 
            onClick={() => navigate("/")} 
            variant="ghost"
            className="hover:bg-purple-500/10"
            data-testid="back-to-map-button"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Retour à la carte
          </Button>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent mt-4">
            Panneau d'administration
          </h1>
        </div>
      </header>

      {/* Content */}
      <div className="container mx-auto px-4 py-8">
        <Tabs defaultValue="suggestions" className="w-full">
          <TabsList className="bg-gray-800/50 border border-purple-500/30">
            <TabsTrigger value="suggestions" className="data-[state=active]:bg-purple-600" data-testid="suggestions-tab">
              Suggestions ({suggestions.length})
            </TabsTrigger>
            <TabsTrigger value="radars" className="data-[state=active]:bg-purple-600" data-testid="radars-tab">
              Radars ({approvedRadars.length})
            </TabsTrigger>
            <TabsTrigger value="users" className="data-[state=active]:bg-purple-600" data-testid="users-tab">
              Utilisateurs ({users.length})
            </TabsTrigger>
          </TabsList>

          {/* Suggestions Tab */}
          <TabsContent value="suggestions" className="mt-6">
            {suggestions.length === 0 ? (
              <Card className="bg-gray-800/50 border-purple-500/30">
                <CardContent className="py-12 text-center">
                  <p className="text-purple-300">Aucune suggestion en attente</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {suggestions.map((radar) => (
                  <Card key={radar.id} className="bg-gray-800/50 border-purple-500/30 hover:border-purple-500/50 transition" data-testid={`suggestion-${radar.id}`}>
                    <CardHeader>
                      <CardTitle className="text-purple-300">{radar.name}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <p className="text-sm text-gray-400 mb-2">Position: ({radar.x.toFixed(2)}%, {radar.y.toFixed(2)}%)</p>
                        <p className="text-sm text-gray-400">Par: {radar.created_by}</p>
                      </div>
                      
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedRadar(radar)}
                          className="flex-1 border-purple-500/30 hover:bg-purple-500/10"
                          data-testid={`view-radar-${radar.id}`}
                        >
                          <Eye className="w-4 h-4 mr-2" />
                          Voir
                        </Button>
                      </div>
                      
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleApprove(radar.id)}
                          className="flex-1 bg-green-600 hover:bg-green-700"
                          data-testid={`approve-radar-${radar.id}`}
                        >
                          <CheckCircle className="w-4 h-4 mr-2" />
                          Approuver
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleReject(radar.id)}
                          variant="destructive"
                          className="flex-1"
                          data-testid={`reject-radar-${radar.id}`}
                        >
                          <XCircle className="w-4 h-4 mr-2" />
                          Rejeter
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleDelete(radar.id)}
                          variant="destructive"
                          data-testid={`delete-radar-${radar.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Approved Radars Tab */}
          <TabsContent value="radars" className="mt-6">
            {approvedRadars.length === 0 ? (
              <Card className="bg-gray-800/50 border-purple-500/30">
                <CardContent className="py-12 text-center">
                  <p className="text-purple-300">Aucun radar approuvé</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {approvedRadars.map((radar) => (
                  <Card key={radar.id} className="bg-gray-800/50 border-purple-500/30 hover:border-purple-500/50 transition" data-testid={`approved-radar-${radar.id}`}>
                    <CardHeader>
                      <CardTitle className="text-purple-300">{radar.name}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <p className="text-sm text-gray-400 mb-2">Position: ({radar.x.toFixed(2)}%, {radar.y.toFixed(2)}%)</p>
                        <p className="text-sm text-gray-400">Par: {radar.created_by}</p>
                      </div>
                      
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedRadar(radar)}
                          className="flex-1 border-purple-500/30 hover:bg-purple-500/10"
                          data-testid={`view-approved-radar-${radar.id}`}
                        >
                          <Eye className="w-4 h-4 mr-2" />
                          Voir
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleDelete(radar.id, true)}
                          variant="destructive"
                          data-testid={`delete-approved-radar-${radar.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Users Tab */}
          <TabsContent value="users" className="mt-6 space-y-6">
            {/* Add to Whitelist */}
            <Card className="bg-gray-800/50 border-purple-500/30">
              <CardHeader>
                <CardTitle className="text-purple-300">Ajouter à la whitelist</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-3">
                  <div className="flex-1">
                    <Label htmlFor="discordId" className="text-purple-300">Discord ID</Label>
                    <Input
                      id="discordId"
                      value={newDiscordId}
                      onChange={(e) => setNewDiscordId(e.target.value)}
                      placeholder="Ex: 765363417975488552"
                      className="bg-gray-700 border-purple-500/30 text-white"
                      data-testid="discord-id-input"
                    />
                  </div>
                  <Button 
                    onClick={handleAddWhitelist}
                    className="bg-purple-600 hover:bg-purple-700 self-end"
                    data-testid="add-whitelist-button"
                  >
                    <UserPlus className="w-4 h-4 mr-2" />
                    Ajouter
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Users List */}
            <Card className="bg-gray-800/50 border-purple-500/30">
              <CardHeader>
                <CardTitle className="text-purple-300">Liste des utilisateurs</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {users.map((u) => (
                    <div 
                      key={u.discord_id} 
                      className="flex items-center justify-between p-4 bg-gray-700/50 rounded-lg border border-purple-500/20"
                      data-testid={`user-${u.discord_id}`}
                    >
                      <div className="flex items-center gap-3">
                        {u.avatar && (
                          <img 
                            src={`https://cdn.discordapp.com/avatars/${u.discord_id}/${u.avatar}.png`}
                            alt={u.username}
                            className="w-10 h-10 rounded-full"
                          />
                        )}
                        <div>
                          <p className="font-semibold text-purple-200">{u.username}</p>
                          <p className="text-sm text-gray-400">{u.discord_id}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-3">
                        {u.role === "admin" && (
                          <span className="px-3 py-1 bg-purple-600 text-white text-xs rounded-full">Admin</span>
                        )}
                        {u.whitelisted && (
                          <span className="px-3 py-1 bg-green-600 text-white text-xs rounded-full">Whitelist</span>
                        )}
                        
                        {u.role !== "admin" && (
                          <Button
                            size="sm"
                            onClick={() => handleDeleteUser(u.discord_id)}
                            variant="destructive"
                            data-testid={`delete-user-${u.discord_id}`}
                          >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Supprimer
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* View Radar Modal */}
      <Dialog open={!!selectedRadar} onOpenChange={() => setSelectedRadar(null)}>
        <DialogContent className="bg-gray-900 border-purple-500/30 text-white max-w-3xl max-h-[90vh] overflow-y-auto" data-testid="view-radar-modal">
          <DialogHeader>
            <DialogTitle className="text-purple-400">{selectedRadar?.name}</DialogTitle>
          </DialogHeader>
          
          {selectedRadar && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-purple-300 mb-2">Photo du radar in-game</h3>
                <img 
                  src={`${API}/uploads/${selectedRadar.radar_image}`}
                  alt="Radar"
                  className="w-full h-64 object-contain rounded-lg border border-purple-500/30 cursor-pointer hover:opacity-80 transition bg-gray-800"
                  onClick={() => setSelectedImage(`${API}/uploads/${selectedRadar.radar_image}`)}
                />
                <p className="text-xs text-gray-400 mt-1 text-center">Cliquez pour agrandir</p>
              </div>
              
              <div>
                <h3 className="text-sm font-semibold text-purple-300 mb-2">Photo de la position sur la map</h3>
                <img 
                  src={`${API}/uploads/${selectedRadar.map_image}`}
                  alt="Map Position"
                  className="w-full h-64 object-contain rounded-lg border border-purple-500/30 cursor-pointer hover:opacity-80 transition bg-gray-800"
                  onClick={() => setSelectedImage(`${API}/uploads/${selectedRadar.map_image}`)}
                />
                <p className="text-xs text-gray-400 mt-1 text-center">Cliquez pour agrandir</p>
              </div>
            </div>
          )}
          
          <DialogFooter>
            <Button 
              onClick={() => setSelectedRadar(null)}
              className="bg-purple-600 hover:bg-purple-700"
              data-testid="close-modal-button"
            >
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Image Zoom Modal */}
      <Dialog open={!!selectedImage} onOpenChange={() => setSelectedImage(null)}>
        <DialogContent className="bg-gray-900 border-purple-500/30 text-white max-w-7xl max-h-[95vh] overflow-auto p-2">
          <DialogHeader>
            <DialogTitle className="text-purple-400">Image agrandie</DialogTitle>
          </DialogHeader>
          
          {selectedImage && (
            <div className="flex items-center justify-center p-4">
              <img 
                src={selectedImage}
                alt="Agrandie"
                className="max-w-full h-auto rounded-lg"
              />
            </div>
          )}
          
          <DialogFooter>
            <Button 
              onClick={() => setSelectedImage(null)}
              className="bg-purple-600 hover:bg-purple-700"
            >
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default AdminPage;
