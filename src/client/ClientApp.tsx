import { useCallback, useState } from 'react';
import { Home as HomeIcon, MessageCircle, ReceiptText, UserRound } from 'lucide-react';
import { useApp } from '../data/store';
import { Banner, TabBar } from '../ui/kit';
import { AuthScreen, Splash, Welcome } from './Auth';
import { Home, type Cart } from './Home';
import { Checkout } from './Checkout';
import { OrderDetail, Orders } from './Orders';
import { Chat } from './Chat';
import { ProfileScreen } from './Profile';
import { useBackClose } from '../lib/backStack';

type Tab = 'home' | 'orders' | 'chat' | 'profile';
const ACTIVE = ['pending', 'ongoing', 'preparing', 'packing', 'delivery'];

export default function ClientApp() {
  const { ready, profile, snap, unread } = useApp();
  const [splash, setSplash] = useState(true); const [auth, setAuth] = useState<'welcome' | 'register' | 'login'>('welcome');
  const [tab, setTab] = useState<Tab>('home'); const [cart, setCart] = useState<Cart>({});
  const [checkout, setCheckout] = useState(false); const [orderId, setOrderId] = useState<string | null>(null);
  const done = useCallback(() => setSplash(false), []);
  // phone BACK: order detail -> orders list -> Home; login/register -> welcome
  useBackClose(!!profile && tab !== 'home', () => setTab('home'));
  useBackClose(!!profile && !!orderId, () => setOrderId(null));
  useBackClose(!profile && auth !== 'welcome', () => setAuth('welcome'));

  let body;
  if (splash || !ready) body = <Splash onDone={done} />;
  else if (!profile) body = auth === 'welcome' ? <Welcome onRegister={() => setAuth('register')} onLogin={() => setAuth('login')} /> : <AuthScreen mode={auth} onSwitch={() => setAuth(auth === 'login' ? 'register' : 'login')} onBack={() => setAuth('welcome')} />;
  else {
    const activeCount = snap.orders.filter(o => ACTIVE.includes(o.status)).length;
    body = (
      <>
        <Banner />
        <div className="relative flex min-h-0 flex-1 flex-col">
          {orderId ? <OrderDetail id={orderId} onBack={() => setOrderId(null)} onChat={() => { setOrderId(null); setTab('chat'); }} />
            : tab === 'home' ? <Home cart={cart} setCart={setCart} openCart={() => setCheckout(true)} openOrder={o => { setTab('orders'); setOrderId(o.id); }} openChat={() => setTab('chat')} />
            : tab === 'orders' ? <Orders onOpen={o => setOrderId(o.id)} />
            : tab === 'chat' ? <Chat orderId={null} /> : <ProfileScreen />}
          {checkout && <Checkout cart={cart} setCart={setCart} onClose={() => setCheckout(false)} onPlaced={o => { setCheckout(false); setTab('orders'); setOrderId(o?.id ?? null); }} />}
        </div>
        <TabBar<Tab> value={tab} onChange={t => { setOrderId(null); setTab(t); }} badges={{ orders: activeCount, chat: unread(profile.id) }} tabs={[
          { id: 'home', label: 'Home', icon: <HomeIcon size={21} /> }, { id: 'orders', label: 'Orders', icon: <ReceiptText size={21} /> },
          { id: 'chat', label: 'Chat', icon: <MessageCircle size={21} /> }, { id: 'profile', label: 'Profile', icon: <UserRound size={21} /> }]} />
      </>
    );
  }
  return <div className="shell">{body}</div>;
}
