import { lazy, Suspense } from 'react';
import {ToastViewport} from './feedback/Toast';
import './interface-font.css';
import './ui-polish.css';
import './navigation.css';
import {createBrowserRouter,RouterProvider} from 'react-router-dom';
import Home from './pages/Home';
import Login from './pages/Login';
import CreateShop from './pages/CreateShop'; 
const ShopDashboard = lazy(() => import('./pages/ShopDashboard/ShopDashboard'));
import PublicShop from './pages/PublicShop'; 
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
import Profile from './pages/Profile'; 
import ProductDetail from './pages/ProductDetail'; 
import { hostnameShop } from './website/api';
import RequireAdmin from './auth/RequireAdmin';
import RequireCustomer from './auth/RequireCustomer';
const ThemePreviews = lazy(() => import('./website/ThemePreviews'));
const MyOrders = lazy(() => import('./pages/MyOrders'));
const Cart = lazy(() => import('./pages/Cart'));
const ShoppingAssistant = lazy(() => import('./shopping/ShoppingAssistant'));
const ScanProduct = lazy(() => import('./shopping/ScanProduct'));
const SupportPage = lazy(() => import('./pages/SupportPage'));

const subdomain=hostnameShop();
const routes=subdomain?[
  {path:'/login',element:<Login/>},
  {path:'/support',element:<SupportPage shopSubdomain={subdomain}/>},
  {path:'/orders',element:<MyOrders shopSubdomain={subdomain}/>},
  {path:'/*',element:<PublicShop hostnameSubdomain={subdomain}/>},
]:[
  {path:'/',element:<Home/>},
  {path:'/login',element:<Login/>},
  {path:'/admin/login',element:<Login adminOnly/>},
  {path:'/themes/preview',element:<ThemePreviews/>},
  {path:'/search',element:<Home/>},
  {path:'/ai-shopping',element:<RequireCustomer><ShoppingAssistant/></RequireCustomer>},
  {path:'/scan',element:<RequireCustomer><ScanProduct/></RequireCustomer>},
  {path:'/create-shop',element:<RequireCustomer><CreateShop/></RequireCustomer>},
  {path:'/dashboard',element:<ShopDashboard/>},
  {path:'/shop/:subdomain/*',element:<PublicShop/>},
  {path:'/admin',element:<RequireAdmin><AdminDashboard/></RequireAdmin>},
  {path:'/profile',element:<Profile/>},
  {path:'/wishlist',element:<Profile/>},
  {path:'/orders',element:<MyOrders/>},
  {path:'/cart',element:<Cart/>},
  {path:'/support',element:<SupportPage/>},
  {path:'/product/:id',element:<ProductDetail/>},
];
const router=createBrowserRouter(routes);

export default function AppShell(){
  return <><ToastViewport/><Suspense fallback={<p style={{padding:40,fontFamily:'var(--lf-font)'}}>Loading Local Find…</p>}><RouterProvider router={router}/></Suspense></>;
}
