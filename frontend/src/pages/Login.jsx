import {useFeedbackState} from '../feedback/useFeedbackState';
import {toast} from '../feedback/notify';
import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom'; 
import { GoogleLogin } from '@react-oauth/google';
import { loginDestination } from '../auth/loginDestination.mjs';

import {API_BASE} from '../apiBase';

const EyeOpenIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
);

const EyeClosedIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
    <line x1="2" y1="2" x2="22" y2="22"/>
  </svg>
);

export default function Login({ adminOnly = false }) {
  const [isLogin, setIsLogin] = useState(true);
  const [isForgotPassword, setIsForgotPassword] = useState(false); 
  const [resetStep, setResetStep] = useState(1); 
  
  const [showPassword, setShowPassword] = useState(false); 
  const [message, setMessage] = useFeedbackState('message',{ text: '', type: '' });
  const [submitting, setSubmitting] = useState(false);
  
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [resetData, setResetData] = useState({ email: '', otp: '', newPassword: '' }); 
  
  const navigate = useNavigate();
  const location = useLocation(); 
  const returnUrl = location.state?.returnTo || new URLSearchParams(location.search).get('returnTo') || '/';

  const completeLogin = data => {
    if (adminOnly && data.user?.role !== 'admin') {
      setMessage({ text: 'This account does not have admin access. Use your admin account or the regular login page.', type: 'error' });
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    toast.success(isLogin?'Welcome back.':'Your account is ready. Welcome to Local Find.');
    navigate(adminOnly ? '/admin' : loginDestination(data.user?.role, returnUrl), { replace: true });
  };

  const handleChange = (e) => { setFormData({ ...formData, [e.target.name]: e.target.value }); };
  const handleResetChange = (e) => { setResetData({ ...resetData, [e.target.name]: e.target.value }); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setMessage({ text: '', type: '' });

    if (!isLogin && !formData.name.trim()) {
      return setMessage({ text: "Please enter your full name.", type: 'error' });
    }
    if (!formData.email.trim()) {
      return setMessage({ text: "Please enter your email address.", type: 'error' });
    }
    if (!formData.password) {
      return setMessage({ text: "Please enter your password.", type: 'error' });
    }

    const url = `${API_BASE}/${isLogin ? 'login' : 'register'}`;
    const payload = isLogin ? { email: formData.email, password: formData.password } : formData;

    setSubmitting(true);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      
      if (response.ok) {
        completeLogin(data);
      } else {
        setMessage({ text: data.message || "Something went wrong", type: 'error' });
      }
    } catch (error) {
      setMessage({ text: 'Cannot connect to Local Find. Please make sure the backend server is running and try again.', type: 'error' });
    } finally { setSubmitting(false); }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault(); 
    setMessage({ text: '', type: '' });

    if (!resetData.email.trim()) {
      return setMessage({ text: "Please enter your registered email address.", type: 'error' });
    }

    try {
      const response = await fetch(`${API_BASE}/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetData.email })
      });
      const data = await response.json();
      if (response.ok) {
        setMessage({ text: data.message, type: 'success' });
        setResetStep(2); 
      } else {
        setMessage({ text: data.message, type: 'error' });
      }
    } catch (error) {
      setMessage({ text: "Error sending OTP.", type: 'error' });
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setMessage({ text: '', type: '' });

    if (!resetData.otp.trim() || !resetData.newPassword) {
      return setMessage({ text: "Please provide both the OTP and the new password.", type: 'error' });
    }

    try {
      const response = await fetch(`${API_BASE}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetData.email, otp: resetData.otp, newPassword: resetData.newPassword })
      });
      const data = await response.json();
      if (response.ok) {
        setMessage({ text: "Password Updated Successfully!", type: 'success' });
        setTimeout(() => {
          setIsForgotPassword(false); 
          setResetStep(1);
          setIsLogin(true);
          setMessage({ text: '', type: '' });
        }, 1000);
      } else {
        setMessage({ text: data.message, type: 'error' });
      }
    } catch (error) {
      setMessage({ text: "Error resetting password.", type: 'error' });
    }
  };

  const decodeJwt = (token) => {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));
      return JSON.parse(jsonPayload);
    } catch (e) { return null; }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      const decodedData = decodeJwt(credentialResponse.credential);
      if (!decodedData) return setMessage({ text: "Google token read error.", type: 'error' });

      const response = await fetch(`${API_BASE}/google-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: credentialResponse.credential })
      });

      const data = await response.json();
      if (response.ok) {
        completeLogin(data);
      } else {
        setMessage({ text: data.message, type: 'error' });
      }
    } catch (error) {
      setMessage({ text: "Network Error with Google Login.", type: 'error' });
    }
  };

  const colors = {
    darkest: '#06141B',
    dark: '#11212D',
    mediumDark: '#253745',
    medium: '#4A5C6A',
    light: '#9BA8AB',
    lightest: '#CCD0CF',
    white: '#FFFFFF'
  };

  const styles = {
    pageWrapper: {
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: `radial-gradient(circle at 50% 0%, ${colors.medium} 0%, ${colors.dark} 100%)`, 
      fontFamily: 'var(--lf-font)',
      padding: '20px',
      boxSizing: 'border-box'
    },
    cardContainer: {
      display: 'flex',
      width: '100%',
      maxWidth: '1050px',
      height: '620px', 
      borderRadius: '16px', 
      boxShadow: '0 20px 60px rgba(6, 20, 27, 0.2)', 
      overflow: 'hidden',
      backgroundColor: colors.darkest, 
      position: 'relative',
      transform: 'translateZ(0)'
    },
    leftPanel: {
      flex: '1',
      background: `linear-gradient(145deg, ${colors.darkest} 0%, ${colors.mediumDark} 100%)`,
      color: colors.white,
      padding: '60px 50px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      position: 'relative',
      overflow: 'hidden',
      borderTopLeftRadius: '16px',
      borderBottomLeftRadius: '16px'
    },
    decorativeCircle1: {
      position: 'absolute', top: '-15%', left: '-15%', width: '400px', height: '400px',
      borderRadius: '50%', background: `radial-gradient(circle, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0) 70%)`, pointerEvents: 'none'
    },
    decorativeCircle2: {
      position: 'absolute', bottom: '-20%', right: '-20%', width: '300px', height: '300px',
      borderRadius: '50%', background: `radial-gradient(circle, rgba(74,92,106,0.15) 0%, rgba(0,0,0,0) 70%)`, pointerEvents: 'none'
    },
    brandTitleLeft: {
      fontSize: '48px', fontWeight: '800', color: colors.white, margin: '0 0 15px 0',
      letterSpacing: '-1.2px', zIndex: 1 
    },
    brandSubtitle: {
      fontSize: '15px', color: colors.light, marginBottom: '40px', lineHeight: '1.6', fontWeight: '400', zIndex: 1
    },
    featureList: {
      listStyle: 'none', padding: 0, margin: 0, zIndex: 1
    },
    featureItem: {
      display: 'flex', alignItems: 'center', marginBottom: '18px', fontSize: '14px', color: colors.lightest, fontWeight: '500'
    },
    featureDot: {
      width: '8px', height: '8px', borderRadius: '50%', backgroundColor: colors.light, marginRight: '14px',
      boxShadow: '0 0 8px rgba(155,168,171,0.6)'
    },
    rightPanel: {
      flex: '1.2',
      padding: '40px 80px',
      backgroundColor: '#FFFFFF',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      position: 'relative',
      borderTopRightRadius: '16px',
      borderBottomRightRadius: '16px'
    },
    title: {
      color: colors.darkest, margin: '0 0 4px 0', fontSize: '30px', fontWeight: '650', letterSpacing: '-0.75px'
    },
    subtitle: {
      color: colors.medium, fontSize: '14px', marginBottom: '15px', fontWeight: '500'
    },
    alertBox: {
      padding: '10px 14px',
      borderRadius: '10px',
      fontSize: '13px',
      fontWeight: '600',
      marginBottom: '15px',
      backgroundColor: message.type === 'success' ? 'rgba(40, 167, 69, 0.1)' : 'rgba(220, 53, 69, 0.1)',
      color: message.type === 'success' ? '#155724' : '#721c24',
      border: `1px solid ${message.type === 'success' ? '#c3e6cb' : '#f5c6cb'}`
    },
    formFieldsWrapper: {
      height: '220px', 
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'flex-start'
    },
    label: {
      display: 'block', fontSize: '13px', fontWeight: '550', color: colors.mediumDark, marginBottom: '5px', marginLeft: '2px'
    },
    input: {
      width: '100%',
      padding: '14px 18px',
      borderRadius: '12px', 
      border: '1px solid #cbd5dd', 
      backgroundColor: '#F8F9FA', 
      fontSize: '14px',
      color: colors.darkest,
      boxSizing: 'border-box',
      marginBottom: '12px',
      outline: 'none',
      fontWeight: '400'
    },
    button: {
      width: '100%',
      padding: '14px',
      borderRadius: '12px', 
      background: `linear-gradient(145deg, ${colors.mediumDark}, ${colors.darkest})`, 
      color: colors.white,
      border: `1px solid ${colors.darkest}`,
      fontSize: '15px',
      fontWeight: '700',
      cursor: 'pointer',
      boxShadow: '0 2px 5px rgba(6,20,27,0.12)',
      marginTop: '2px',
      transition: 'all 0.2s ease',
      textShadow: 'none'
    },
    linkText: {
      color: colors.mediumDark, fontSize: '13px', cursor: 'pointer', fontWeight: '700', textDecoration: 'none'
    },
    divider: {
      display: 'flex', alignItems: 'center', margin: '12px 0'
    },
    line: {
      flex: 1, height: '1px', backgroundColor: colors.lightest, border: 'none',
      boxShadow: '0 1px 0 rgba(255,255,255,0.8)' 
    },
    bottomTypography: {
      fontSize: '13px', color: colors.medium, textAlign: 'center', margin: '0', fontWeight: '500'
    },
    bottomLink: {
      color: colors.darkest, fontWeight: '800', cursor: 'pointer', marginLeft: '6px', textDecoration: 'underline'
    }
  };

  const renderFormContent = () => {
    if (isForgotPassword) {
      return (
        <div style={{ width: '100%', maxWidth: '380px', margin: '0 auto' }}>
          <h2 style={styles.title}>Reset Password</h2>
          <p style={styles.subtitle}>Enter your registered email to receive a reset code.</p>
          
          {message.text && <div style={styles.alertBox}>{message.text}</div>}

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {resetStep === 1 ? (
              <form onSubmit={handleSendOtp}>
                <label style={styles.label}>Registered Email</label>
                <input type="email" name="email" value={resetData.email} onChange={handleResetChange} style={styles.input} autoComplete="off" />
                <button type="submit" style={styles.button}>Send OTP</button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword}>
                <label style={styles.label}>Email</label>
                <input type="email" value={resetData.email} disabled style={{ ...styles.input, opacity: 0.6 }} />
                
                <label style={styles.label}>6-Digit OTP</label>
                <input type="text" name="otp" value={resetData.otp} onChange={handleResetChange} maxLength="6" style={styles.input} autoComplete="off" />
                
                <label style={styles.label}>New Password</label>
                <input type="password" name="newPassword" value={resetData.newPassword} onChange={handleResetChange} minLength="8" maxLength="72" required style={styles.input} autoComplete="new-password" />
                
                <button type="submit" style={styles.button}>Update Password</button>
              </form>
            )}
          </div>
          
          <div style={{ textAlign: 'left', marginTop: '15px' }}>
            <span style={styles.linkText} onClick={() => { setIsForgotPassword(false); setResetStep(1); setMessage({text:'', type:''}); }}>
              &larr; Back to Sign In
            </span>
          </div>
        </div>
      );
    }

    return (
      <div style={{ width: '100%', maxWidth: '380px', margin: '0 auto' }}>
        <h2 style={styles.title}>{adminOnly ? 'Admin Sign In' : isLogin ? 'Sign in' : 'Create an account'}</h2>
        <p style={styles.subtitle}>
          {adminOnly ? 'Sign in to manage shops, people, orders and website themes.' : isLogin ? 'Use your email and password to continue.' : 'Create an account to shop locally or register your business.'}
        </p>

        {message.text && <div style={styles.alertBox}>{message.text}</div>}
        
        <form onSubmit={handleSubmit}>
          <div style={styles.formFieldsWrapper}>
            {!isLogin && (
              <div>
                <label style={styles.label}>Full Name</label>
                <input type="text" name="name" value={formData.name} onChange={handleChange} style={styles.input} autoComplete="name" />
              </div>
            )}
            
            <div>
              <label htmlFor="login-email" style={styles.label}>Email Address</label>
              <input id="login-email" type="email" name="email" value={formData.email} onChange={handleChange} style={styles.input} autoComplete="email" />
            </div>
            
            <div>
              <label htmlFor="login-password" style={styles.label}>Password</label>
              <div style={{ position: 'relative' }}>
                <input 
                  type={showPassword ? "text" : "password"} 
                  id="login-password"
                  name="password" 
                  value={formData.password} 
                  onChange={handleChange} 
                  style={{...styles.input, marginBottom: '0'}} 
                  autoComplete="current-password"
                />
                <span 
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ position: 'absolute', right: '16px', top: '14px', cursor: 'pointer', opacity: 0.6, color: colors.darkest, display: 'flex', alignItems: 'center' }}
                >
                  {showPassword ? <EyeOpenIcon /> : <EyeClosedIcon />}
                </span>
              </div>
            </div>
          </div>
          
          <div style={{ textAlign: 'right', marginBottom: '10px', marginTop: '5px', height: '18px' }}>
            {isLogin && (
              <span style={styles.linkText} onClick={() => { setIsForgotPassword(true); setMessage({text:'', type:''}); }}>
                Forgot password?
              </span>
            )}
          </div>
          
          <button 
            type="submit" 
            disabled={submitting}
            style={styles.button}
            onMouseDown={(e) => {
              e.target.style.transform = 'translateY(2px)';
              e.target.style.boxShadow = '0 2px 5px rgba(6, 20, 27, 0.4), inset 0 1px 1px rgba(255,255,255,0.1)';
            }}
            onMouseUp={(e) => {
              e.target.style.transform = 'translateY(0)';
              e.target.style.boxShadow = styles.button.boxShadow;
            }}
            onMouseLeave={(e) => {
              e.target.style.transform = 'translateY(0)';
              e.target.style.boxShadow = styles.button.boxShadow;
            }}
          >
            {submitting ? 'Signing in…' : adminOnly ? 'Sign In to Admin' : isLogin ? 'Sign In' : 'Sign Up'}
          </button>
        </form>

        <div style={styles.divider}>
          <div style={styles.line}></div>
          <span style={{ padding: '0 12px', color: colors.light, fontSize: '11px', fontWeight: '700' }}>OR</span>
          <div style={styles.line}></div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
          <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => { console.log('Google Login Failed'); }} />
        </div>
        
        {adminOnly ? <div style={styles.bottomTypography}><a href="/login" style={styles.bottomLink}>Customer / shopkeeper login</a></div> : <div style={styles.bottomTypography}>
          {isLogin ? "Don't have an account yet?" : "Already have an account?"}
          <span style={styles.bottomLink} onClick={() => {
              setIsLogin(!isLogin);
              setFormData({ name: '', email: '', password: '' });
              setMessage({ text: '', type: '' });
            }}>
            {isLogin ? 'Create one' : 'Sign in'}
          </span>
        </div>}
      </div>
    );
  };

  return (
    <div className="lf-auth" style={styles.pageWrapper}>
      <style>
        {`
          input:-webkit-autofill,
          input:-webkit-autofill:hover,
          input:-webkit-autofill:focus,
          input:-webkit-autofill:active {
            -webkit-box-shadow: 0 0 0 30px #F8F9FA inset !important;
            -webkit-text-fill-color: #06141B !important;
          }
        `}
      </style>
      <div className="lf-auth-card" style={styles.cardContainer}>
        
        <div className="lf-auth-brand" style={styles.leftPanel}>
          <div style={styles.decorativeCircle1}></div>
          <div style={styles.decorativeCircle2}></div>
          
          <h1 style={styles.brandTitleLeft}>Local Find.</h1>
          <p style={styles.brandSubtitle}>
            Find products at nearby shops, compare prices and order locally. Shopkeepers can manage their business and website from one account.
          </p>
          
          <ul style={styles.featureList}>
            <li style={styles.featureItem}>
              <span style={styles.featureDot}></span>
              Find shops near you
            </li>
            <li style={styles.featureItem}>
              <span style={styles.featureDot}></span>
              Browse products and place orders
            </li>
            <li style={styles.featureItem}>
              <span style={styles.featureDot}></span>
              Manage your shop online
            </li>
          </ul>
        </div>

        <div className="lf-auth-form" style={styles.rightPanel}>
          {renderFormContent()}
        </div>

      </div>
    </div>
  );
}
