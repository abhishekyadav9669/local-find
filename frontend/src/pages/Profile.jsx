import PageNavigation from '../components/PageNavigation';
import {API_BASE} from '../apiBase';
import {customerApi} from '../auth/customerSession';
import {toast} from '../feedback/notify';
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';


export default function Profile() {
  const navigate = useNavigate();
  const location = useLocation();
  
  const [activeTab, setActiveTab] = useState('profile');
  const [user, setUser] = useState(null);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [wishlistProducts, setWishlistProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // ⭐ PROFILE EDIT STATES
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({ name: '', phone: '', address: '' });
  
  // ⭐ OLA MAPS SEARCH STATES
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [isFetchingGps, setIsFetchingGps] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const token = localStorage.getItem('token');

  const colors = {
    darkest: '#06141B', dark: '#11212D', mediumDark: '#253745', medium: '#4A5C6A',
    light: '#9BA8AB', lightest: '#CCD0CF', white: '#FFFFFF', bgGrey: '#F8F9FA',
    border: '#E2E8F0', primaryBlue: '#0ea5e9', focusBlue: '#38bdf8', red: '#ef4444'
  };

  useEffect(() => {
    if (location.pathname === '/wishlist') setActiveTab('wishlist');
    else if (location.pathname === '/profile') setActiveTab('profile');
    else if (location.pathname === '/orders') setActiveTab('orders');
  }, [location.pathname]);

  useEffect(() => {
    const userString = localStorage.getItem('user');
    if (!token || !userString || userString === 'undefined') {
      navigate('/login');
      return;
    }
    try {
      const parsedUser = JSON.parse(userString);
      setUser(parsedUser);
      setEditData({ name: parsedUser.name || '', phone: parsedUser.phone || '', address: parsedUser.address || '' });
    } catch (e) {
      navigate('/login');
    }

    const savedWishlist = localStorage.getItem('wishlist');
    const initialIds = savedWishlist ? JSON.parse(savedWishlist) : [];
    setWishlistIds(initialIds);
    fetchWishlistData(initialIds);
  }, [navigate, token]);

  const fetchWishlistData = async (localIds) => {
    setIsLoading(true);
    try {
      let finalWishlistIds = localIds;
      try {
        const wishlistRes = await axios.get(`${API_BASE}/api/wishlist`, { headers: { Authorization: `Bearer ${token}` } });
        if (wishlistRes.data?.wishlist) {
          finalWishlistIds = wishlistRes.data.wishlist;
          setWishlistIds(finalWishlistIds);
        }
      } catch (err) {}

      if (finalWishlistIds.length === 0) {
        setWishlistProducts([]);
        setIsLoading(false);
        return;
      }
      const prodRes = await axios.get(`${API_BASE}/api/products`);
      if (prodRes.data) {
        setWishlistProducts(prodRes.data.filter(p => finalWishlistIds.includes(p._id || p.id)));
      }
    } catch (error) {} 
    finally { setIsLoading(false); }
  };

  const removeFromWishlist = async (productId) => {
    try {
      await axios.post(`${API_BASE}/api/wishlist/toggle`, { productId }, { headers: { Authorization: `Bearer ${token}` } });
      const updatedIds = wishlistIds.filter(id => id !== productId);
      setWishlistIds(updatedIds);
      setWishlistProducts(prev => prev.filter(p => (p._id || p.id) !== productId));
      localStorage.setItem('wishlist', JSON.stringify(updatedIds));
      toast.success('Removed from your wishlist.');
    } catch (error) { toast.error(error.response?.data?.message||'Wishlist could not be updated.'); }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('wishlist'); 
    toast.success('Signed out.');
    navigate('/');
  };

  const handleSaveProfile = async () => {
    if(editData.phone && editData.phone.length !== 10) {
      toast.error("Mobile number must be exactly 10 digits.");
      return;
    }
    try {
      const updatedUser = { ...user, ...editData };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setIsEditing(false);
      toast.success('Profile details saved on this device.');
    } catch (error) {
      toast.error('Error updating profile');
    }
  };

  const handleInputChange = (e) => {
    let { name, value } = e.target;
    if (name === 'phone') {
      value = value.replace(/\D/g, ''); 
      if (value.length > 10) value = value.slice(0, 10);
    }
    setEditData({ ...editData, [name]: value });
    if (name === 'address') setShowSuggestions(true);
  };

  // ⭐ OLA MAPS AUTOCOMPLETE
  useEffect(() => {
    const controller = new AbortController();
    const fetchSuggestions = async () => {
      if (!isEditing || editData.address.length < 3 || !showSuggestions) {
        setAddressSuggestions([]);
        return;
      }
      try {
        const data = await customerApi('/map/autocomplete?input=' + encodeURIComponent(editData.address), {signal: controller.signal});
        if (!controller.signal.aborted) setAddressSuggestions(data.predictions || []);
      } catch (error) {}
    };
    const debounceTimer = setTimeout(fetchSuggestions, 400); 
    return () => {clearTimeout(debounceTimer);controller.abort();};
  }, [editData.address, isEditing, showSuggestions]);

  const handleSelectSuggestion = (place) => {
    setEditData({ ...editData, address: place.description });
    setAddressSuggestions([]);
    setShowSuggestions(false);
  };

  const handleCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser.");
      return;
    }
    setIsFetchingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const data = await customerApi('/map/reverse-geocode?' + new URLSearchParams({lat: latitude, lng: longitude}));
          if (data.results?.length > 0) {
            setEditData(prev => ({ ...prev, address: data.results[0].formatted_address }));
            setShowSuggestions(false);
          }
        } catch (error) {
          toast.error("Could not fetch exact address from GPS.");
        }
        setIsFetchingGps(false);
      },
      () => {
        toast.error("Failed to get current location. Please allow location access.");
        setIsFetchingGps(false);
      }
    );
  };

  const styles = {
    page: { minHeight: '100vh', height: '100vh', fontFamily: 'var(--lf-font)', backgroundColor: colors.bgGrey, margin: 0, padding: 0, width: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' },
    navButton: { padding: '0 18px', height: '40px', borderRadius: '10px', background: `linear-gradient(145deg, ${colors.mediumDark}, ${colors.darkest})`, color: colors.white, border: '1.2px solid rgba(255, 255, 255, 0.35)', fontSize: '13.5px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' },
    
    container: { maxWidth: '1300px', width: '100%', margin: '30px auto', display: 'flex', gap: '30px', padding: '0 20px', boxSizing: 'border-box', flex: 1, overflow: 'hidden' },
    
    sidebar: { width: '280px', backgroundColor: colors.white, borderRadius: '16px', border: `1px solid ${colors.border}`, padding: '24px 16px', height: 'fit-content', flexShrink: 0, boxSizing: 'border-box' },
    userBrief: { padding: '0 16px 24px', borderBottom: `1px solid ${colors.border}`, marginBottom: '16px', textAlign: 'center' },
    avatar: { width: '80px', height: '80px', borderRadius: '50%', backgroundColor: colors.mediumDark, color: colors.white, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px', fontWeight: '700', margin: '0 auto 12px' },
    userName: { fontSize: '18px', fontWeight: '650', color: colors.darkest, margin: '0 0 4px' },
    userEmail: { fontSize: '13px', color: colors.medium, margin: 0 },
    

    // ⭐ Content area with hidden scrollbar and proper sizing
    contentArea: { flex: 1, backgroundColor: colors.white, borderRadius: '16px', border: `1px solid ${colors.border}`, padding: '32px', overflowY: 'auto', maxHeight: 'calc(100vh - 150px)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' },
    contentHeader: { fontSize: '24px', fontWeight: '650', color: colors.darkest, margin: '0 0 30px', borderBottom: `1px solid ${colors.border}`, paddingBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },

    // ⭐ Original large product grid card sizing matching Home.jsx
    productGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '24px' },
    productCard: { backgroundColor: colors.white, borderRadius: '18px', border: '1px solid #cbd5dd', overflow: 'hidden', cursor: 'pointer', display: 'flex', flexDirection: 'column', height: '100%', boxShadow: '0 6px 20px rgba(0,0,0,0.04)' },
    productImgContainer: { width: '100%', height: '190px', backgroundColor: '#f8fafc', position: 'relative' },
    productImg: { width: '100%', height: '100%', objectFit: 'cover' },
    heartIconBg: { position: 'absolute', top: '12px', right: '12px', backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: '50%', width: '34px', height: '34px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
    productInfo: { padding: '18px', display: 'flex', flexDirection: 'column', flex: 1 },
    productName: { fontSize: '15px', fontWeight: '700', color: colors.darkest, margin: '0 0 6px 0' },
    priceRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '12px' },
    priceText: { fontSize: '17px', fontWeight: '700', color: colors.darkest },
    viewBtn: { padding: '10px 20px', borderRadius: '12px', background: `linear-gradient(145deg, ${colors.mediumDark}, ${colors.darkest})`, color: '#ffffff', border: 'none', fontSize: '14px', fontWeight: '700', cursor: 'pointer' },
    
    // ⭐ Perfectly centered empty state for Orders & Wishlist
    emptyState: { textAlign: 'center', margin: 'auto', padding: '40px 20px', color: colors.medium, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1 },

    inputLabel: { display: 'block', fontSize: '13.5px', fontWeight: '700', color: colors.dark, marginBottom: '8px' },
    inputWrapper: { position: 'relative', width: '100%', display: 'block' },
    premiumInput: { width: '100%', padding: '14px 18px', border: '1px solid #cbd5dd', borderRadius: '12px', fontSize: '15px', boxSizing: 'border-box', outline: 'none', backgroundColor: '#F8FAFC', color: colors.darkest },
    readOnlyInput: { width: '100%', padding: '14px 18px', border: '1px solid #cbd5dd', borderRadius: '12px', fontSize: '15px', backgroundColor: '#F1F5F9', color: '#64748B', cursor: 'not-allowed', boxSizing: 'border-box' },
    
    gpsStandaloneBtn: { padding: '6px 14px', background: `linear-gradient(145deg, #e0f2fe, #bae6fd)`, color: colors.primaryBlue, border: 'none', borderRadius: '8px', fontSize: '12.5px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' },
    
    suggestionsBox: { position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: colors.white, border: '1px solid #cbd5dd', borderRadius: '12px', boxShadow: '0 12px 30px rgba(0,0,0,0.15)', zIndex: 99999, maxHeight: '160px', overflowY: 'auto', marginTop: '4px', scrollbarWidth: 'none', msOverflowStyle: 'none' },
    suggestionItem: { padding: '12px 16px', borderBottom: `1px solid ${colors.border}`, cursor: 'pointer', fontSize: '14px', color: colors.dark, backgroundColor: colors.white },
  };

  if (!user) return null;

  return (
    <div className="lf-profile" style={styles.page}>
      <style>{`
        body, html, #root { margin: 0 !important; padding: 0 !important; box-sizing: border-box; max-width: 100vw !important; overflow: hidden; height: 100vh; }





        
        .premium-input:focus { border-color: ${colors.focusBlue} !important; background-color: ${colors.white} !important; box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.15) !important; }
        .sugg-item:hover { background-color: #F1F5F9 !important; color: ${colors.primaryBlue} !important; }
        
        /* Hide scrollbars completely across content area and suggestions */
        .suggestionsBox::-webkit-scrollbar { display: none; }
        .contentArea::-webkit-scrollbar { display: none; }
        .contentArea { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      <PageNavigation><button type="button" className="lf-nav-action" onClick={() => navigate('/')}>Back to Home</button></PageNavigation>

      <div style={styles.container}>
        <div className="lf-profile-menu" style={styles.sidebar}>
          <div style={styles.userBrief}>
            <div style={styles.avatar}>
              {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <h2 style={styles.userName}>{user.name || 'User'}</h2>
            <p style={styles.userEmail}>{user.email}</p>
          </div>

          <nav className="lf-nav-surface" aria-label="Account navigation">
          <button type="button" className="lf-nav-action" aria-current={activeTab === 'profile' ? "page" : undefined} onClick={() => { navigate('/profile'); setActiveTab('profile'); setIsEditing(false); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
            My Profile
          </button>

          <button type="button" className="lf-nav-action" aria-current={activeTab === 'orders' ? "page" : undefined} onClick={() => { navigate('/orders'); setActiveTab('orders'); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
            My Orders
          </button>

          <button type="button" className="lf-nav-action" aria-current={activeTab === 'wishlist' ? "page" : undefined} onClick={() => { navigate('/wishlist'); setActiveTab('wishlist'); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
            My Wishlist ({wishlistIds.length})
          </button>

          {user.role !== 'shopkeeper' && (
            <button type="button" className="lf-nav-action" onClick={() => navigate('/create-shop')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
              Create Shop
            </button>
          )}
          {user.role === 'shopkeeper' && (
            <button type="button" className="lf-nav-action" onClick={() => navigate('/dashboard')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9"></rect><rect x="14" y="3" width="7" height="5"></rect><rect x="14" y="12" width="7" height="9"></rect><rect x="3" y="16" width="7" height="5"></rect></svg>
              Shop Dashboard
            </button>
          )}

          <button type="button" className="lf-nav-action" onClick={handleLogout}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
            Log Out
          </button>
          </nav>
        </div>

        <div style={styles.contentArea} className="contentArea">
          {activeTab === 'profile' && (
            <div>
              <div style={styles.contentHeader}>
                <span>Profile Information</span>
                {!isEditing ? (
                  <button className="lf-profile-action lf-profile-primary" style={styles.navButton} onClick={() => setIsEditing(true)}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                    Edit Profile
                  </button>
                ) : (
                  <div style={{display: 'flex', gap: '12px'}}>
                    <button className="lf-profile-action lf-profile-secondary" style={{...styles.navButton, background: '#f1f5f9', color: colors.dark, border: '1px solid #cbd5dd', boxShadow: 'none'}} 
                      onClick={() => {
                        setIsEditing(false);
                        setEditData({ name: user.name || '', phone: user.phone || '', address: user.address || '' });
                        setShowSuggestions(false);
                      }}>
                      Cancel
                    </button>
                    <button className="lf-profile-action lf-profile-primary" style={styles.navButton} onClick={handleSaveProfile}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
                      Save
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gap: '20px', maxWidth: '700px' }}>
                <div>
                  <label style={styles.inputLabel}>Full Name</label>
                  {isEditing ? (
                    <input type="text" name="name" value={editData.name} onChange={handleInputChange} style={styles.premiumInput} className="premium-input" placeholder="e.g. Rahul Sharma" />
                  ) : (
                    <div style={{...styles.premiumInput, backgroundColor: colors.white}}>{user.name || 'Not provided'}</div>
                  )}
                </div>
                
                <div>
                  <label style={styles.inputLabel}>Email Address</label>
                  <div style={styles.readOnlyInput}>{user.email} <span style={{fontSize:'12px', marginLeft:'6px'}}>(Non-editable)</span></div>
                </div>

                <div>
                  <label style={styles.inputLabel}>Mobile Number (Required for Orders)</label>
                  {isEditing ? (
                    <div style={styles.inputWrapper}>
                      <span style={{position: 'absolute', left: '18px', top: '50%', transform: 'translateY(-50%)', fontWeight: '700', color: colors.medium, fontSize: '14.5px'}}>+91</span>
                      <input type="text" name="phone" value={editData.phone} onChange={handleInputChange} style={{...styles.premiumInput, paddingLeft: '52px'}} className="premium-input" placeholder="Enter 10-digit number" />
                    </div>
                  ) : (
                    <div style={{...styles.premiumInput, backgroundColor: colors.white}}>
                      {user.phone ? <span style={{fontWeight: '700', letterSpacing:'0.5px'}}>+91 {user.phone}</span> : <span style={{color: colors.light, fontStyle: 'italic'}}>No phone number added</span>}
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label style={{ ...styles.inputLabel, margin: 0 }}>Delivery Address (Required for Orders)</label>
                    {isEditing && (
                      <button type="button" className="lf-profile-action lf-profile-secondary" style={styles.gpsStandaloneBtn} onClick={handleCurrentLocation}>
                        {isFetchingGps ? 'Locating...' : <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg> Auto GPS</>}
                      </button>
                    )}
                  </div>
                  
                  {isEditing ? (
                    <div style={styles.inputWrapper}>
                      <textarea 
                        name="address" 
                        value={editData.address} 
                        onChange={handleInputChange} 
                        style={{...styles.premiumInput, height: '85px', resize: 'none'}} 
                        className="premium-input"
                        placeholder="Search your area..." 
                        autoComplete="off" 
                        spellCheck="false"
                      />

                      {addressSuggestions.length > 0 && showSuggestions && (
                        <div style={styles.suggestionsBox} className="suggestionsBox">
                          {addressSuggestions.map((place, idx) => (
                            <div key={idx} style={styles.suggestionItem} className="sugg-item" onClick={() => handleSelectSuggestion(place)}>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{marginRight: '8px', verticalAlign: 'middle'}}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /></svg>
                              {place.description}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{...styles.premiumInput, backgroundColor: colors.white, minHeight: '80px', whiteSpace: 'pre-wrap'}}>
                      {user.address ? <span style={{fontWeight: '600', lineHeight: '1.5'}}>{user.address}</span> : <span style={{color: colors.light, fontStyle: 'italic'}}>No delivery address saved yet</span>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div style={{display: 'flex', flexDirection: 'column', flex: 1, height: '100%'}}>
              <h1 style={styles.contentHeader}>My Order History</h1>
              <div style={styles.emptyState}>
                <svg width="55" height="55" viewBox="0 0 24 24" fill="none" stroke={colors.border} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{marginBottom: '14px'}}>
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>
                </svg>
                <h3 style={{color: colors.dark, margin: '0 0 6px', fontSize: '18px'}}>No orders found</h3>
                <p style={{margin: '0 0 20px', fontSize: '14.5px'}}>Looks like you haven't placed any orders yet. Start exploring local shops!</p>
                <button className="lf-profile-action lf-profile-primary" style={styles.navButton} onClick={() => navigate('/')}>Explore Shops</button>
              </div>
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div>
              <h1 style={styles.contentHeader}>My Saved Items</h1>
              {isLoading ? (
                <div style={styles.emptyState}>Loading your wishlist...</div>
              ) : wishlistProducts.length > 0 ? (
                <div style={styles.productGrid}>
                  {wishlistProducts.map((product) => (
                    <div key={product._id || product.id} style={styles.productCard} className="prod-card" onClick={() => navigate(`/product/${product._id || product.id}`)}>
                      <div style={styles.productImgContainer}>
                        <img src={product.imageUrl || 'https://via.placeholder.com/400'} alt={product.name} style={styles.productImg} />
                        <div className="heart-btn" style={styles.heartIconBg} onClick={(e) => { e.stopPropagation(); removeFromWishlist(product._id || product.id); }}>
                          <svg width="17" height="17" viewBox="0 0 24 24" fill={colors.red} stroke={colors.red} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                        </div>
                      </div>
                      <div style={styles.productInfo}>
                        <h3 style={styles.productName}>{product.name}</h3>
                        <div style={styles.priceRow}>
                          <span style={styles.priceText}>₹{product.price}</span>
                          <button className="lf-profile-action lf-profile-primary" style={styles.viewBtn}>View</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={styles.emptyState}>
                  <svg width="55" height="55" viewBox="0 0 24 24" fill="none" stroke={colors.border} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{marginBottom: '14px'}}>
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
                  </svg>
                  <h3 style={{color: colors.dark, margin: '0 0 6px', fontSize: '18px'}}>Your wishlist is empty</h3>
                  <p style={{margin: '0 0 20px', fontSize: '14.5px'}}>Explore products and tap the heart icon to save them here.</p>
                  <button className="lf-profile-action lf-profile-primary" style={styles.navButton} onClick={() => navigate('/')}>Start Shopping</button>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
