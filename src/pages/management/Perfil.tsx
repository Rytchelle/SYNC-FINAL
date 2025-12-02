import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../../components/layout';
import { Avatar, Button, TextField } from '@mui/material';
import { FaUser, FaEnvelope, FaPhone, FaSignOutAlt, FaEdit, FaSave, FaTimes, FaArrowLeft } from 'react-icons/fa';
import { logout } from '../../services/auth';

const Perfil: React.FC = () => {
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);

  // Detectar tema
  useEffect(() => {
    const checkTheme = () => {
      setIsDarkMode(document.documentElement.classList.contains('dark'));
    };
    checkTheme();
    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const [userStatus, setUserStatus] = useState('online'); 

  const [userData, setUserData] = useState({
    name: '',
    email: '',
    phone: '',
    position: '',
    avatar: ''
  });
  const [, setLoading] = useState(true);

  const [editData, setEditData] = useState(userData);
  const [errors, setErrors] = useState({
    email: '',
    phone: ''
  });

  // Carregar dados reais do perfil
  const loadProfileData = async () => {
    try {
      setLoading(true);
      
      // Extrair dados do token JWT
      const token = localStorage.getItem('user_token');
      const userRole = localStorage.getItem('userRole') || 'OPERADOR';
      let userEmail = '';
      let userName = 'Usuário';
      
      if (token) {
        try {
          const payload = JSON.parse(atob(token.split('.')[1]));
          
          userEmail = payload.sub || payload.email || '';
          
          // Tentar extrair nome de várias formas possíveis
          if (payload.name) {
            userName = payload.name;
          } else if (payload.fullName) {
            userName = payload.fullName;
          } else if (payload.username) {
            userName = payload.username;
          } else if (userEmail) {
            // Usar a parte antes do @ do email
            userName = userEmail.split('@')[0];
          }
        } catch (err) {
          userName = 'Usuário';
        }
      }
      
      // Gerar dados do perfil baseados apenas no token (sem buscar funcionários)
      const profileData = {
        name: userName.charAt(0).toUpperCase() + userName.slice(1), // Capitalizar primeira letra
        email: userEmail || 'usuario@empresa.com',
        phone: '(11) 99999-9999',
        position: getRoleDisplayName(userRole),
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(userName)}&background=3b82f6&color=fff&size=256`
      };
      
      setUserData(profileData);
      setEditData(profileData);
      
    } catch (error) {
      // Manter dados padrão em caso de erro
      const defaultData = {
        name: 'Usuário',
        email: 'usuario@empresa.com',
        phone: '(11) 99999-9999',
        position: 'Funcionário',
        avatar: 'https://via.placeholder.com/150x150/6366f1/ffffff?text=👤'
      };
      setUserData(defaultData);
      setEditData(defaultData);
    } finally {
      setLoading(false);
    }
  };

  // Função para exibir nome amigável da role
  const getRoleDisplayName = (role: string) => {
    const roleNames: { [key: string]: string } = {
      'ADMIN': 'Administrador',
      'GERENTE': 'Gerente',
      'OPERADOR': 'Operador'
    };
    return roleNames[role] || 'Usuário';
  };

  // Carregar dados iniciais
  useEffect(() => {
    loadProfileData();
  }, []);

  const handleEdit = () => {
    setEditData(userData);
    setIsEditing(true);
  };

  const handleSave = () => {
    // Validar antes de salvar
    const newErrors = {
      email: editData.email && !validateEmail(editData.email) ? 'Email inválido' : '',
      phone: editData.phone && !validatePhone(editData.phone) ? 'Telefone inválido' : ''
    };

    setErrors(newErrors);

    // Se houver erros, não salvar
    if (newErrors.email || newErrors.phone) {
      return;
    }

    setUserData(editData);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditData(userData);
    setErrors({ email: '', phone: '' });
    setIsEditing(false);
  };

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validatePhone = (phone: string): boolean => {
    // Remove todos os caracteres não numéricos
    const cleanPhone = phone.replace(/\D/g, '');
    // Aceita telefones com 10 ou 11 dígitos (com ou sem DDD)
    return cleanPhone.length >= 10 && cleanPhone.length <= 11;
  };

  const formatPhone = (value: string): string => {
    // Remove tudo que não é número
    const numbers = value.replace(/\D/g, '');
    
    // Limita a 11 dígitos
    const limited = numbers.slice(0, 11);
    
    // Se não tem nada, retorna vazio
    if (limited.length === 0) return '';
    
    // Formata o telefone progressivamente
    if (limited.length <= 2) {
      return `(${limited}`;
    } else if (limited.length <= 6) {
      return `(${limited.slice(0, 2)}) ${limited.slice(2)}`;
    } else if (limited.length <= 10) {
      return `(${limited.slice(0, 2)}) ${limited.slice(2, 6)}-${limited.slice(6)}`;
    } else {
      return `(${limited.slice(0, 2)}) ${limited.slice(2, 7)}-${limited.slice(7)}`;
    }
  };

  const handleInputChange = (field: string, value: string) => {
    let newValue = value;
    let newErrors = { ...errors };

    // Validação específica por campo
    if (field === 'email') {
      if (value && !validateEmail(value)) {
        newErrors.email = 'Email inválido';
      } else {
        newErrors.email = '';
      }
    }

    if (field === 'phone') {
      // Formata o telefone enquanto digita
      newValue = formatPhone(value);
      
      // Valida o telefone
      if (value && !validatePhone(value)) {
        newErrors.phone = 'Telefone inválido. Use formato: (XX) XXXXX-XXXX';
      } else {
        newErrors.phone = '';
      }
    }

    setErrors(newErrors);
    setEditData(prev => ({
      ...prev,
      [field]: newValue
    }));
  };

  

  const handleStatusChange = (newStatus: string) => {
    setUserStatus(newStatus);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'online': return 'var(--success)';
      case 'busy': return 'var(--warning)';
      case 'away': return 'var(--primary)';
      case 'offline': return 'var(--muted)';
      default: return 'var(--success)';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'online': return 'Online';
      case 'busy': return 'Ocupado';
      case 'away': return 'Ausente';
      case 'offline': return 'Offline';
      default: return 'Online';
    }
  };



  const handleLogout = () => {
    console.log('Logout realizado');
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen" style={{ background: isDarkMode ? '#111827' : '#f1f5f9' }}>
      <Header />
      <main className="pt-20 px-6 pb-6">
        <div className="max-w-7xl mx-auto">
          <div className="mb-4">
            <Button
              variant="outlined"
              startIcon={<FaArrowLeft />}
              onClick={() => navigate(-1)}
              sx={{
                color: isDarkMode ? '#94a3b8' : '#475569',
                borderColor: isDarkMode ? '#475569' : '#cbd5e1',
                '&:hover': {
                  backgroundColor: '#3b82f6',
                  color: 'white',
                  borderColor: '#3b82f6'
                }
              }}
            >
              Voltar
            </Button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
            <div className="xl:col-span-3 space-y-6">
              <div 
                className="rounded-xl shadow-lg p-6"
                style={{ 
                  backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                  border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`
                }}
              >
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-semibold flex items-center gap-2" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>
                      <FaUser className="text-blue-500" />
                      Informações Pessoais
                    </h2>
                    {!isEditing ? (
                      <Button
                        variant="outlined"
                        startIcon={<FaEdit />}
                        onClick={handleEdit}
                        sx={{
                          color: '#3b82f6',
                          borderColor: '#3b82f6',
                          '&:hover': {
                            backgroundColor: '#3b82f6',
                            color: 'white',
                            borderColor: '#3b82f6',
                          },
                        }}
                      >
                        Editar
                      </Button>
                    ) : (
                      <div className="flex gap-2">
                        <Button
                          variant="contained"
                          startIcon={<FaSave />}
                          onClick={handleSave}
                          sx={{
                            backgroundColor: '#3b82f6',
                            '&:hover': {
                              backgroundColor: '#2563eb',
                            },
                          }}
                        >
                          Salvar
                        </Button>
                        <Button
                          variant="outlined"
                          startIcon={<FaTimes />}
                          onClick={handleCancel}
                          sx={{
                            color: isDarkMode ? '#94a3b8' : '#475569',
                            borderColor: isDarkMode ? '#475569' : '#cbd5e1',
                            '&:hover': {
                              backgroundColor: isDarkMode ? '#475569' : '#e2e8f0',
                              color: isDarkMode ? '#f1f5f9' : '#1e293b',
                            },
                          }}
                        >
                          Cancelar
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div className="p-4 rounded-lg" style={{ backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc' }}>
                        <label className="block text-sm font-medium mb-2 flex items-center gap-2" style={{ color: isDarkMode ? '#94a3b8' : '#475569' }}>
                          <FaUser className="text-blue-500" />
                          Nome Completo
                        </label>
                        {isEditing ? (
                          <TextField
                            fullWidth
                            value={editData.name}
                            onChange={(e) => handleInputChange('name', e.target.value)}
                            variant="outlined"
                            size="small"
                            sx={{
                              '& .MuiOutlinedInput-root': {
                                backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                                color: isDarkMode ? '#f1f5f9' : '#1e293b',
                                '& .MuiOutlinedInput-notchedOutline': {
                                  borderColor: isDarkMode ? '#475569' : '#cbd5e1',
                                },
                              },
                              '& .MuiInputBase-input': {
                                color: isDarkMode ? '#f1f5f9' : '#1e293b',
                              },
                            }}
                          />
                        ) : (
                          <p className="font-medium" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>{userData.name}</p>
                        )}
                      </div>

                      <div className="p-4 rounded-lg" style={{ backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc' }}>
                        <label className="block text-sm font-medium mb-2 flex items-center gap-2" style={{ color: isDarkMode ? '#94a3b8' : '#475569' }}>
                          <FaEnvelope className="text-blue-500" />
                          Email
                        </label>
                        {isEditing ? (
                          <TextField
                            fullWidth
                            value={editData.email}
                            onChange={(e) => handleInputChange('email', e.target.value)}
                            variant="outlined"
                            size="small"
                            type="email"
                            error={!!errors.email}
                            helperText={errors.email}
                            sx={{
                              '& .MuiOutlinedInput-root': {
                                backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                                color: isDarkMode ? '#f1f5f9' : '#1e293b',
                                '& .MuiOutlinedInput-notchedOutline': {
                                  borderColor: isDarkMode ? '#475569' : '#cbd5e1',
                                },
                              },
                              '& .MuiInputBase-input': {
                                color: isDarkMode ? '#f1f5f9' : '#1e293b',
                              },
                            }}
                          />
                        ) : (
                          <p className="font-medium" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>{userData.email}</p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="p-4 rounded-lg" style={{ backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc' }}>
                        <label className="block text-sm font-medium mb-2 flex items-center gap-2" style={{ color: isDarkMode ? '#94a3b8' : '#475569' }}>
                          <FaUser className="text-blue-500" />
                          Cargo
                        </label>
                        {isEditing ? (
                          <TextField
                            fullWidth
                            value={editData.position}
                            onChange={(e) => handleInputChange('position', e.target.value)}
                            variant="outlined"
                            size="small"
                            sx={{
                              '& .MuiOutlinedInput-root': {
                                backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                                color: isDarkMode ? '#f1f5f9' : '#1e293b',
                                '& .MuiOutlinedInput-notchedOutline': {
                                  borderColor: isDarkMode ? '#475569' : '#cbd5e1',
                                },
                              },
                              '& .MuiInputBase-input': {
                                color: isDarkMode ? '#f1f5f9' : '#1e293b',
                              },
                            }}
                          />
                        ) : (
                          <p className="font-medium" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>{userData.position}</p>
                        )}
                      </div>

                      <div className="p-4 rounded-lg" style={{ backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc' }}>
                        <label className="block text-sm font-medium mb-2 flex items-center gap-2" style={{ color: isDarkMode ? '#94a3b8' : '#475569' }}>
                          <FaPhone className="text-blue-500" />
                          Telefone
                        </label>
                        {isEditing ? (
                          <TextField
                            fullWidth
                            value={editData.phone}
                            onChange={(e) => handleInputChange('phone', e.target.value)}
                            variant="outlined"
                            size="small"
                            error={!!errors.phone}
                            helperText={errors.phone}
                            placeholder="(XX) XXXXX-XXXX"
                            sx={{
                              '& .MuiOutlinedInput-root': {
                                backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                                color: isDarkMode ? '#f1f5f9' : '#1e293b',
                                '& .MuiOutlinedInput-notchedOutline': {
                                  borderColor: isDarkMode ? '#475569' : '#cbd5e1',
                                },
                              },
                              '& .MuiInputBase-input': {
                                color: isDarkMode ? '#f1f5f9' : '#1e293b',
                              },
                            }}
                          />
                        ) : (
                          <p className="font-medium" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>{userData.phone}</p>
                        )}
                      </div>
                    </div>
                  </div>
              </div>
            </div>

            <div className="space-y-6 xl:col-span-1">
              <div 
                className="rounded-xl shadow-lg p-6 text-center"
                style={{ 
                  backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                  border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`
                }}
              >
                  <div className="relative inline-block mb-4">
                    <Avatar
                      src={userData.avatar}
                      alt={userData.name}
                      sx={{ 
                        width: 120, 
                        height: 120, 
                        margin: '0 auto',
                        border: isDarkMode ? '4px solid #334155' : '4px solid white',
                        boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
                        cursor: 'pointer',
                        transition: 'transform 0.2s',
                        '&:hover': {
                          transform: 'scale(1.05)',
                        }
                      }}
                    />
                  </div>
                  <h3 className="text-xl font-semibold mb-1" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>{userData.name}</h3>
                  <p className="mb-3" style={{ color: isDarkMode ? '#94a3b8' : '#475569' }}>{userData.position}</p>
                  
  
                  <div className="mb-4">
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <div 
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: getStatusColor(userStatus) }}
                      ></div>
                      <span className="text-sm font-medium" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>
                        {getStatusText(userStatus)}
                      </span>
                    </div>
                    <p className="text-xs" style={{ color: isDarkMode ? '#94a3b8' : '#475569' }}>
                      Clique no indicador para alterar
                    </p>
                  </div>

              </div>

              <div 
                className="rounded-xl shadow-lg p-6"
                style={{ 
                  backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                  border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`
                }}
              >
                  <h3 className="text-lg font-semibold mb-4 flex items-center gap-2" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>
                    <FaUser className="text-blue-500" />
                    Status
                  </h3>

                  <div className="space-y-3">
                    {['online', 'busy', 'away', 'offline'].map((status) => (
                      <div
                        key={status}
                        className="flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all duration-200"
                        style={{
                          backgroundColor: userStatus === status 
                            ? '#3b82f6' 
                            : isDarkMode ? '#0f172a' : '#f8fafc',
                          color: userStatus === status ? '#ffffff' : isDarkMode ? '#f1f5f9' : '#1e293b'
                        }}
                        onClick={() => handleStatusChange(status)}
                      >
                        <div className="flex items-center gap-3">
                          <div 
                            className="w-3 h-3 rounded-full"
                            style={{ 
                              backgroundColor: userStatus === status ? 'white' : getStatusColor(status)
                            }}
                          ></div>
                          <div>
                            <div className="font-medium">{getStatusText(status)}</div>
                            <div className="text-xs opacity-80">
                              {status === 'online' && 'Disponível para contato'}
                              {status === 'busy' && 'Em reunião ou ocupado'}
                              {status === 'away' && 'Temporariamente ausente'}
                              {status === 'offline' && 'Indisponível'}
                            </div>
                          </div>
                        </div>
                        {userStatus === status && (
                          <div className="text-xs opacity-80">✓ Ativo</div>
                        )}
                      </div>
                    ))}
                  </div>
              </div>

              
              <div 
                className="rounded-xl shadow-lg p-6"
                style={{ 
                  backgroundColor: isDarkMode ? '#1e293b' : '#fef2f2',
                  border: `1px solid ${isDarkMode ? '#334155' : '#fecaca'}`
                }}
              >
                  <div className="text-center mb-4">
                    <div className="w-12 h-12 bg-red-500 rounded-full flex items-center justify-center mx-auto mb-3">
                      <FaSignOutAlt className="text-white text-lg" />
                    </div>
                    <h4 className="font-semibold mb-1" style={{ color: isDarkMode ? '#f1f5f9' : '#1e293b' }}>Sair da Conta</h4>
                    <p className="text-sm" style={{ color: isDarkMode ? '#94a3b8' : '#475569' }}>Encerrar sessão atual</p>
                  </div>
                  <Button
                    variant="outlined"
                    startIcon={<FaSignOutAlt />}
                    onClick={handleLogout}
                    fullWidth
                    sx={{
                      color: '#ef4444',
                      borderColor: '#ef4444',
                      '&:hover': {
                        backgroundColor: '#ef4444',
                        color: 'white',
                        borderColor: '#ef4444',
                      },
                    }}
                  >
                    Sair da Conta
                  </Button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Perfil; 
