import PageNavigation from '../components/PageNavigation';
import {API_BASE} from '../apiBase';
import {toast} from '../feedback/notify';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ShopLocationPicker from '../maps/ShopLocationPicker';
import {validPoint} from '../maps/location';


function CreateShop() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [shopData, setShopData] = useState({
    shopName: '', ownerName: '', category: '', description: '', subdomain: '',
    address: '', city: '', state: '', pincode: '', whatsapp: '',
    openTime: '09:00', closeTime: '21:00', deliveryAvailable: false,
    gstNumber: '', fssaiNumber: '', latitude: '', longitude: ''
  });

  
  // DYNAMIC CATEGORIES STATES
  const [categories, setCategories] = useState([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);

  // Theme Colors matching navbar gradient & app theme
  const colors = {
    darkest: '#06141B',
    dark: '#11212D',
    mediumDark: '#253745',
    medium: '#4A5C6A',
    light: '#9BA8AB',
    white: '#FFFFFF',
    bgGrey: '#F8F9FA',
    border: '#11212D',
    primaryBlue: '#253745',
    focusBlue: '#4A5C6A',
    red: '#ef4444',
    green: '#10b981',
    navGradient: 'linear-gradient(90deg, #0c1822 0%, #152735 50%, #213747 100%)'
  };

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) navigate('/login?returnTo=%2Fcreate-shop');
    else {
      const parsedUser = JSON.parse(storedUser);
      if (parsedUser.role === 'shopkeeper') navigate('/dashboard');
      setUser(parsedUser);
    }
  }, [navigate]);

  // FETCH DYNAMIC CATEGORIES FROM BACKEND
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/categories?activeOnly=true`);
        const data = await response.json();
        setCategories(data);
      } catch (error) {
        console.error('Error fetching categories:', error);
      } finally {
        setIsLoadingCategories(false);
      }
    };
    fetchCategories();
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    
    if (name === 'whatsapp') {
      if (value.length > 10) return;
    }

    setShopData({ ...shopData, [name]: type === 'checkbox' ? checked : value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (shopData.whatsapp.length !== 10) return toast.error("WhatsApp number 10 digits ka hi hona chahiye!");
    if (!validPoint({lat:shopData.latitude,lng:shopData.longitude})) return toast.error("Kripya address search karein ya Current Location button dabayein!");
    if (!/^[a-z0-9]+$/i.test(shopData.subdomain)) return toast.error("Subdomain mein sirf English letters/numbers hone chahiye!");

    try {
      const response = await fetch(`${API_BASE}/create-shop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json',Authorization:`Bearer ${localStorage.getItem('token')||''}` },
        body: JSON.stringify({ ...shopData, ownerId: user.id })
      });
      const data = await response.json();
      
      if (response.ok) {
        toast.success(data.message||"Shop created successfully.");
        localStorage.setItem('user', JSON.stringify(data.user)); 
        if(data.token)localStorage.setItem('token',data.token);
        navigate('/dashboard'); 
      } else {
        toast.error(data.message||"Shop could not be created.");
      }
    } catch (error) {
      toast.error("Server connection failed.");
    }
  };

  if (!user) return <p style={{textAlign: 'center', marginTop: '20vh', fontFamily: 'sans-serif'}}>Loading...</p>;

  return (
    <div className="lf-create-shop" style={{ minHeight: '100vh', background: 'radial-gradient(circle at 50% 0%, #4A5C6A 0%, #11212D 100%)', fontFamily: 'var(--lf-font)', paddingBottom: '60px' }}>
      <style>{`
        body, html { margin: 0 !important; padding: 0 !important; box-sizing: border-box; }
        .sugg-item:hover { background-color: #f1f5f9 !important; color: ${colors.primaryBlue} !important; }
        .gps-btn:hover { filter: brightness(1.08); }
        @media(max-width:650px){.lf-create-shop>div{margin:20px 14px!important}.lf-create-shop form{grid-template-columns:1fr!important}.lf-create-shop>div>div{padding:24px!important}.lf-create-shop input{min-width:0}}
      `}</style>

      <PageNavigation sticky><button type="button" className="lf-nav-action" onClick={() => navigate('/')}>Cancel</button></PageNavigation>

      {/* MAIN PREMIUM CARD WITH NAVBAR GRADIENT HEADER & BORDER */}
      <div style={{ maxWidth: '960px', margin: '40px auto', backgroundColor: colors.white, borderRadius: '20px', border: `1.5px solid ${colors.border}`, overflow: 'hidden', boxShadow: '0 12px 35px rgba(6, 20, 27, 0.08)' }}>
        
        {/* PREMIUM CARD HEADER USING NAVBAR GRADIENT */}
        <div style={{ background: colors.navGradient, padding: '30px 40px', color: colors.white, borderBottom: '1px solid rgba(255, 255, 255, 0.1)' }}>
          <h2 style={{ margin: 0, fontSize: '26px', fontWeight: '650', letterSpacing: '-0.5px' }}>Create your shop</h2>
          <p style={{ margin: '6px 0 0', color: '#94a3b8', fontSize: '14px' }}>Enter your shop details and choose what customers can order online.</p>
        </div>

        <div style={{ padding: '40px' }}>
          <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            
            {/* LEFT COLUMN */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div>
                <label htmlFor="create-shop-shopName" style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: colors.darkest, marginBottom: '6px' }}>Shop name</label>
                <input type="text" id="create-shop-shopName" name="shopName" placeholder="e.g. Sharma General Store" value={shopData.shopName} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '13px 16px', border: `1.5px solid ${colors.border}`, borderRadius: '10px', fontSize: '14.5px', backgroundColor: '#F8FAFC', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label htmlFor="create-shop-ownerName" style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: colors.darkest, marginBottom: '6px' }}>Owner’s full name</label>
                <input type="text" id="create-shop-ownerName" name="ownerName" placeholder="e.g. Rajesh Sharma" value={shopData.ownerName} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '13px 16px', border: `1.5px solid ${colors.border}`, borderRadius: '10px', fontSize: '14.5px', backgroundColor: '#F8FAFC', boxSizing: 'border-box' }} />
              </div>
              
              <div>
                <label htmlFor="create-shop-category" style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: colors.darkest, marginBottom: '6px' }}>Category</label>
                <select id="create-shop-category" name="category" value={shopData.category} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '13px 16px', border: `1.5px solid ${colors.border}`, borderRadius: '10px', fontSize: '14.5px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', cursor: 'pointer' }}>
                  <option value="">Select Category</option>
                  {isLoadingCategories ? (
                    <option disabled>Loading categories...</option>
                  ) : (
                    categories.map((cat) => (
                      <option key={cat._id} value={cat.name}>
                        {cat.icon} {cat.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="create-shop-description" style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: colors.darkest, marginBottom: '6px' }}>Description</label>
                <textarea id="create-shop-description" name="description" placeholder="Short description of your business..." value={shopData.description} onChange={handleChange} className="input-field" style={{ width: '100%', padding: '13px 16px', border: `1.5px solid ${colors.border}`, borderRadius: '10px', fontSize: '14.5px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', height: '100px', resize: 'vertical' }}></textarea>
              </div>
              
              <div>
                <label htmlFor="create-shop-subdomain" style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: colors.darkest, marginBottom: '6px' }}>Shop website address</label>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <input type="text" id="create-shop-subdomain" name="subdomain" placeholder="yourshopname" value={shopData.subdomain} onChange={handleChange} required className="input-field" style={{ padding: '13px 16px', border: `1.5px solid ${colors.border}`, borderTopLeftRadius: '10px', borderBottomLeftRadius: '10px', fontSize: '14.5px', backgroundColor: '#F8FAFC', flex: '1', boxSizing: 'border-box', borderRight: 'none' }} />
                  <span style={{ padding: '13px 16px', backgroundColor: '#e2e8f0', border: `1.5px solid ${colors.border}`, borderTopRightRadius: '10px', borderBottomRightRadius: '10px', fontSize: '13.5px', fontWeight: '700', color: colors.medium }}>.localfind.in</span>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              
              <ShopLocationPicker value={{lat:shopData.latitude,lng:shopData.longitude}} onChange={p=>setShopData(f=>({...f,latitude:p.lat,longitude:p.lng,...Object.fromEntries(['address','city','state','pincode'].filter(k=>p[k]).map(k=>[k,p[k]]))}))}/>
              <div>
                <label htmlFor="create-shop-address" style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: colors.darkest, marginBottom: '6px' }}>Shop address</label>
                <textarea id="create-shop-address" name="address" placeholder="Complete Physical Address" value={shopData.address} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '13px 16px', border: `1.5px solid ${colors.border}`, borderRadius: '10px', fontSize: '14.5px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', height: '65px', resize: 'none' }}></textarea>
              </div>
              
              <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{ flex: '1' }}>
                  <label htmlFor="create-shop-city" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: colors.medium, marginBottom: '4px' }}>City</label>
                  <input type="text" id="create-shop-city" name="city" placeholder="City" value={shopData.city} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '11px 14px', border: `1.5px solid ${colors.border}`, borderRadius: '8px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', fontSize: '13.5px' }} />
                </div>
                <div style={{ flex: '1' }}>
                  <label htmlFor="create-shop-state" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: colors.medium, marginBottom: '4px' }}>State</label>
                  <input type="text" id="create-shop-state" name="state" placeholder="State" value={shopData.state} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '11px 14px', border: `1.5px solid ${colors.border}`, borderRadius: '8px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', fontSize: '13.5px' }} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{ flex: '1' }}>
                  <label htmlFor="create-shop-pincode" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: colors.medium, marginBottom: '4px' }}>PIN code</label>
                  <input type="number" id="create-shop-pincode" name="pincode" placeholder="Pincode" value={shopData.pincode} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '11px 14px', border: `1.5px solid ${colors.border}`, borderRadius: '8px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', fontSize: '13.5px' }} />
                </div>
                <div style={{ flex: '1' }}>
                  <label htmlFor="create-shop-whatsapp" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: colors.medium, marginBottom: '4px' }}>WhatsApp number</label>
                  <input type="text" id="create-shop-whatsapp" name="whatsapp" placeholder="10-digit number" value={shopData.whatsapp} onChange={handleChange} maxLength="10" required className="input-field" style={{ width: '100%', padding: '11px 14px', border: `1.5px solid ${colors.border}`, borderRadius: '8px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', fontSize: '13.5px' }} />
                </div>
              </div>
              
              <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{ flex: '1' }}>
                  <label htmlFor="create-shop-openTime" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: colors.medium, marginBottom: '4px' }}>Opening time</label>
                  <input type="time" id="create-shop-openTime" name="openTime" value={shopData.openTime} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '11px 14px', border: `1.5px solid ${colors.border}`, borderRadius: '8px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', fontSize: '13.5px' }} />
                </div>
                <div style={{ flex: '1' }}>
                  <label htmlFor="create-shop-closeTime" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: colors.medium, marginBottom: '4px' }}>Closing time</label>
                  <input type="time" id="create-shop-closeTime" name="closeTime" value={shopData.closeTime} onChange={handleChange} required className="input-field" style={{ width: '100%', padding: '11px 14px', border: `1.5px solid ${colors.border}`, borderRadius: '8px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', fontSize: '13.5px' }} />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', backgroundColor: '#F8FAFC', border: `1.5px solid ${colors.border}`, borderRadius: '10px', cursor: 'pointer', fontWeight: '600', fontSize: '14px', color: colors.darkest }}>
                <input type="checkbox" name="deliveryAvailable" checked={shopData.deliveryAvailable} onChange={handleChange} style={{ width: '18px', height: '18px', cursor: 'pointer' }} />
                Offer home delivery
              </label>

              <div style={{ display: 'flex', gap: '12px' }}>
                <input type="text" name="gstNumber" aria-label="GST number (optional)" placeholder="GST number (optional)" value={shopData.gstNumber} onChange={handleChange} className="input-field" style={{ flex: '1', padding: '11px 14px', border: `1.5px solid ${colors.border}`, borderRadius: '8px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', fontSize: '13.5px' }} />
                <input type="text" name="fssaiNumber" aria-label="FSSAI licence number (optional)" placeholder="FSSAI licence number (optional)" value={shopData.fssaiNumber} onChange={handleChange} className="input-field" style={{ flex: '1', padding: '11px 14px', border: `1.5px solid ${colors.border}`, borderRadius: '8px', backgroundColor: '#F8FAFC', boxSizing: 'border-box', fontSize: '13.5px' }} />
              </div>

            </div>

            <button type="submit" className="submit-btn" style={{ gridColumn: '1 / -1', padding: '16px', background: 'linear-gradient(145deg, #10b981, #059669)', color: colors.white, border: 'none', fontSize: '16px', fontWeight: '650', cursor: 'pointer', marginTop: '10px', borderRadius: '12px', boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)', transition: 'all 0.2s' }}>
              Create shop
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default CreateShop;
