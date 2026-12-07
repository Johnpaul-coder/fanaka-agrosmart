'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://fanaka-agrosmart.onrender.com';

type NavKey = 'overview' | 'logistics' | 'escrow' | 'users' | 'products' | 'activity';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [activeNav, setActiveNav] = useState<NavKey>('overview');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [dispatchForm, setDispatchForm] = useState<Record<number, { name: string; phone: string; hub: string }>>({});
  const [newHub, setNewHub] = useState({ hub_name: '', county: '', capacity_tons: '100', manager_phone: '+2547' });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const getToken = () =>
    localStorage.getItem('fanaka_token') || localStorage.getItem('token') || '';

  const fetchOverview = async () => {
    const token = getToken();
    if (!token) {
      router.push('/');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/admin/overview`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        router.push('/dashboard');
        return;
      }
      if (!res.ok) throw new Error('Failed to load admin overview');
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err.message || 'Unable to connect to backend');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const assignDispatch = async (orderId: number) => {
    const entry = dispatchForm[orderId];
    if (!entry?.name || !entry?.phone) {
      showToast('Enter rider name and phone number first.');
      return;
    }
    setBusyAction(true);
    await fetch(`${API_URL}/api/admin/orders/${orderId}/dispatch`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({
        carrier_name: entry.name,
        carrier_phone: entry.phone,
        hub_name: entry.hub || '',
      }),
    });
    await fetchOverview();
    setBusyAction(false);
    showToast(`Order #${orderId} dispatched to ${entry.name}`);
  };

  const updateOrderStage = async (orderId: number, status: string) => {
    setBusyAction(true);
    await fetch(`${API_URL}/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status }),
    });
    await fetchOverview();
    setBusyAction(false);
    showToast(status === 'delivered' ? `Order #${orderId} delivered - Escrow released!` : `Order #${orderId} updated to ${status}`);
  };

  const createHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHub.hub_name || !newHub.county) return;
    setBusyAction(true);
    await fetch(`${API_URL}/api/admin/hubs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({
        hub_name: newHub.hub_name,
        county: newHub.county,
        capacity_tons: Number(newHub.capacity_tons) || 50,
        manager_phone: newHub.manager_phone,
      }),
    });
    setNewHub({ hub_name: '', county: '', capacity_tons: '100', manager_phone: '+2547' });
    await fetchOverview();
    setBusyAction(false);
    showToast('New Collection Hub added to network');
  };

  const adjustQuality = async (userId: number, newScore: number) => {
    await fetch(`${API_URL}/api/admin/users/${userId}/quality`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ quality_score: newScore }),
    });
    await fetchOverview();
    showToast(`Updated trust score to ${newScore}/100`);
  };

  const toggleProduct = async (productId: number) => {
    await fetch(`${API_URL}/api/admin/products/${productId}/toggle`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    await fetchOverview();
    showToast('Listing visibility updated');
  };

  const seedDemo = async () => {
    setBusyAction(true);
    await fetch(`${API_URL}/api/admin/seed-demo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    await fetchOverview();
    setBusyAction(false);
    showToast('Live demo hubs, orders, escrow & AI scans populated!');
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#142c20', color: '#fff', fontFamily: 'sans-serif', gap: 12 }}>
        <div style={{ width: 38, height: 38, borderRadius: '50%', border: '3px solid rgba(255,255,255,0.2)', borderTopColor: '#e07b2a' }} />
        <p style={{ fontWeight: 700, letterSpacing: '0.02em', margin: 0 }}>Initializing Fanaka Operations Command...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f0e8', padding: 24, color: '#991b1b', fontFamily: 'sans-serif', fontWeight: 700 }}>
        {error || 'No admin data available.'}
      </div>
    );
  }

  const financials = data.financials || { escrow_held: 0, escrow_released: 0, total_commission: 0 };
  const pendingOrders = (data.logistics || []).filter((o: any) => o.status !== 'delivered');
  const highSeverityScans = (data.activity || []).filter((a: any) => a.severity === 'High');

  const filteredUsers = (data.users || []).filter((u: any) => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesSearch =
      u.full_name.toLowerCase().includes(search.toLowerCase()) ||
      u.phone_number.includes(search);
    return matchesRole && matchesSearch;
  });

  const navItems: { key: NavKey; label: string; badge?: number }[] = [
    { key: 'overview', label: 'Command Overview' },
    { key: 'logistics', label: 'Logistics & Dispatch', badge: pendingOrders.length },
    { key: 'escrow', label: 'M-Pesa Escrow Ledger', badge: (data.payments || []).length },
    { key: 'users', label: 'Users & Trust Scores', badge: (data.users || []).length },
    { key: 'products', label: 'Marketplace Catalog', badge: (data.products || []).length },
    { key: 'activity', label: 'AI Crop Doctor Alerts', badge: (data.activity || []).length },
  ];

  const badgeStyle = (bg: string, color: string): React.CSSProperties => ({
    display: 'inline-block',
    padding: '3px 9px',
    borderRadius: 999,
    fontSize: '0.72rem',
    fontWeight: 700,
    background: bg,
    color,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
  });

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f3efe6', color: '#111827', fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}>
      {/* Left Sidebar Navigation */}
      <aside style={{ width: 256, background: '#142c20', color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px 16px', flexShrink: 0 }}>
        <div>
          <div style={{ padding: '0 10px 22px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 9, background: '#e07b2a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1rem', color: '#fff' }}>
                F
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', letterSpacing: '-0.01em' }}>
                  Fanaka <span style={{ color: '#f09448' }}>AgroSmart</span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Operations Desk
                </div>
              </div>
            </div>
          </div>

          <nav style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {navItems.map((item) => {
              const active = activeNav === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveNav(item.key)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '11px 14px',
                    borderRadius: 10,
                    border: 'none',
                    background: active ? '#e07b2a' : 'transparent',
                    color: active ? '#fff' : 'rgba(255,255,255,0.78)',
                    fontWeight: active ? 700 : 500,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && (
                    <span style={{ background: active ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.12)', padding: '2px 8px', borderRadius: 999, fontSize: '0.72rem', fontWeight: 700 }}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            onClick={seedDemo}
            disabled={busyAction}
            style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.22)', background: 'rgba(255,255,255,0.08)', color: '#f09448', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
          >
            {busyAction ? 'Syncing...' : '+ Populate Demo Data'}
          </button>
          <button
            onClick={() => {
              localStorage.removeItem('fanaka_user');
              localStorage.removeItem('fanaka_token');
              localStorage.removeItem('token');
              router.push('/');
            }}
            style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top Workspace Header */}
        <header style={{ background: '#fff', borderBottom: '1px solid #e5e7eb', padding: '16px 28px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#142c20' }}>
              {navItems.find((n) => n.key === activeNav)?.label}
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#6b7280' }}>
              Real-time agritech supply chain, M-Pesa escrow custody & AI crop surveillance
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={badgeStyle('#dcfce7', '#166534')}>System Online</span>
            <button
              onClick={fetchOverview}
              style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
            >
              Refresh Live Feed
            </button>
          </div>
        </header>

        {toast && (
          <div style={{ background: '#142c20', color: '#fff', padding: '10px 28px', fontSize: '0.84rem', fontWeight: 600, borderBottom: '2px solid #e07b2a' }}>
            {toast}
          </div>
        )}

        <main style={{ padding: '24px 28px', maxWidth: 1280, width: '100%', margin: '0 auto' }}>
          {/* Top KPI Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16, marginBottom: 24 }}>
            <div style={{ background: '#fff', borderRadius: 14, padding: '18px 20px', border: '1px solid #e5e7eb', borderLeft: '4px solid #1a3a2a' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>Active Network Users</div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#142c20', marginTop: 4 }}>
                {data.counts.farmer + data.counts.agro_shop + data.counts.supplier + data.counts.consumer}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#4b5563', marginTop: 4 }}>
                {data.counts.farmer} Farmers · {data.counts.agro_shop} Agro-Shops · {data.counts.supplier} Suppliers
              </div>
            </div>

            <div style={{ background: '#fff', borderRadius: 14, padding: '18px 20px', border: '1px solid #e5e7eb', borderLeft: '4px solid #e07b2a' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>M-Pesa Escrow Held</div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#142c20', marginTop: 4 }}>
                KES {financials.escrow_held.toLocaleString()}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#4b5563', marginTop: 4 }}>
                Released: KES {financials.escrow_released.toLocaleString()}
              </div>
            </div>

            <div style={{ background: '#fff', borderRadius: 14, padding: '18px 20px', border: '1px solid #e5e7eb', borderLeft: '4px solid #16a34a' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>Platform Fee Revenue</div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#166534', marginTop: 4 }}>
                KES {financials.total_commission.toLocaleString()}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#4b5563', marginTop: 4 }}>
                5% automated escrow settlement
              </div>
            </div>

            <div style={{ background: '#fff', borderRadius: 14, padding: '18px 20px', border: '1px solid #e5e7eb', borderLeft: '4px solid #dc2626' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: '#6b7280' }}>Action Queue</div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#142c20', marginTop: 4 }}>
                {pendingOrders.length} Orders
              </div>
              <div style={{ fontSize: '0.75rem', color: '#b91c1c', fontWeight: 600, marginTop: 4 }}>
                {highSeverityScans.length} High-Severity Crop Alerts
              </div>
            </div>
          </div>

          {/* COMMAND OVERVIEW TAB */}
          {activeNav === 'overview' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 20 }}>
              {/* Quick Dispatch Reaction Card */}
              <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e5e7eb', padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#142c20' }}>Pending Dispatches & Transit</h2>
                  <button onClick={() => setActiveNav('logistics')} style={{ background: 'none', border: 'none', color: '#e07b2a', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}>
                    Open Full Dispatch Board &rarr;
                  </button>
                </div>
                {pendingOrders.length === 0 ? (
                  <p style={{ color: '#6b7280', fontSize: '0.86rem' }}>All orders delivered. Click "+ Populate Demo Data" in the sidebar to simulate live orders.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {pendingOrders.slice(0, 4).map((o: any) => (
                      <div key={o.id} style={{ padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Order #{o.id} · {o.product_name} ({o.quantity})</div>
                          <div style={{ fontSize: '0.78rem', color: '#4b5563', marginTop: 2 }}>Buyer: {o.buyer_name} ({o.buyer_phone})</div>
                          {o.notes && <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 600, marginTop: 4 }}>{o.notes}</div>}
                        </div>
                        <span style={badgeStyle(o.status === 'in_transit' ? '#dbeafe' : '#fef3c7', o.status === 'in_transit' ? '#1e40af' : '#92400e')}>
                          {o.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent AI Crop Alerts Card */}
              <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e5e7eb', padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#142c20' }}>Latest AI Crop Doctor Scans</h2>
                  <button onClick={() => setActiveNav('activity')} style={{ background: 'none', border: 'none', color: '#e07b2a', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}>
                    View All Scans &rarr;
                  </button>
                </div>
                {(data.activity || []).length === 0 ? (
                  <p style={{ color: '#6b7280', fontSize: '0.86rem' }}>No crop leaf diagnoses submitted yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {data.activity.slice(0, 4).map((a: any) => (
                      <div key={a.id} style={{ padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{a.crop_type}: {a.diagnosis_name}</div>
                          <div style={{ fontSize: '0.78rem', color: '#4b5563', marginTop: 2 }}>Farmer: {a.farmer_name} · Confidence: {a.confidence}%</div>
                        </div>
                        <span style={badgeStyle(a.severity === 'High' ? '#fee2e2' : '#dcfce7', a.severity === 'High' ? '#991b1b' : '#166534')}>
                          {a.severity}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LOGISTICS & DISPATCH TAB */}
          {activeNav === 'logistics' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Add Collection Hub Bar */}
              <form onSubmit={createHub} style={{ background: '#fff', borderRadius: 14, border: '1px solid #e5e7eb', padding: 18, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#4b5563', marginBottom: 4 }}>New Collection Hub Name</label>
                  <input
                    placeholder="e.g. Machakos Aggregation Hub"
                    value={newHub.hub_name}
                    onChange={(e) => setNewHub({ ...newHub, hub_name: e.target.value })}
                    style={{ border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 12px', fontSize: '0.84rem', width: 220 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#4b5563', marginBottom: 4 }}>County</label>
                  <input
                    placeholder="e.g. Machakos"
                    value={newHub.county}
                    onChange={(e) => setNewHub({ ...newHub, county: e.target.value })}
                    style={{ border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 12px', fontSize: '0.84rem', width: 150 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#4b5563', marginBottom: 4 }}>Capacity (Tons)</label>
                  <input
                    type="number"
                    value={newHub.capacity_tons}
                    onChange={(e) => setNewHub({ ...newHub, capacity_tons: e.target.value })}
                    style={{ border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 12px', fontSize: '0.84rem', width: 110 }}
                  />
                </div>
                <button type="submit" style={{ background: '#142c20', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: '0.84rem', fontWeight: 700, cursor: 'pointer' }}>
                  + Register Hub
                </button>
                <div style={{ marginLeft: 'auto', fontSize: '0.8rem', color: '#4b5563', fontWeight: 600 }}>
                  Active Hubs: {(data.hubs || []).length}
                </div>
              </form>

              {/* Dispatch Table */}
              <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', textAlign: 'left' }}>
                  <thead style={{ background: '#f9fafb', fontSize: '0.74rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                    <tr>
                      <th style={{ padding: '12px 16px' }}>Order</th>
                      <th style={{ padding: '12px 16px' }}>Produce / Input</th>
                      <th style={{ padding: '12px 16px' }}>Buyer</th>
                      <th style={{ padding: '12px 16px' }}>Carrier & Hub Assignment</th>
                      <th style={{ padding: '12px 16px' }}>Stage & Escrow Release</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.logistics || []).length === 0 ? (
                      <tr><td colSpan={5} style={{ padding: 24, textAlign: 'center', color: '#6b7280' }}>No orders in queue.</td></tr>
                    ) : data.logistics.map((o: any) => (
                      <tr key={o.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                        <td style={{ padding: '12px 16px', fontWeight: 700 }}>#{o.id}</td>
                        <td style={{ padding: '12px 16px' }}>{o.product_name} ({o.quantity})</td>
                        <td style={{ padding: '12px 16px' }}>{o.buyer_name} ({o.buyer_phone})</td>
                        <td style={{ padding: '12px 16px' }}>
                          {o.notes ? (
                            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#142c20', background: '#ecfdf5', padding: '5px 10px', borderRadius: 6, display: 'inline-block' }}>
                              {o.notes}
                            </span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              <input
                                placeholder="Rider name"
                                style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: '0.78rem' }}
                                onChange={(e) => setDispatchForm((prev) => ({ ...prev, [o.id]: { ...prev[o.id], name: e.target.value } }))}
                              />
                              <input
                                placeholder="07..."
                                style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: '0.78rem', width: 96 }}
                                onChange={(e) => setDispatchForm((prev) => ({ ...prev, [o.id]: { ...prev[o.id], phone: e.target.value } }))}
                              />
                              <select
                                style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: '0.78rem' }}
                                onChange={(e) => setDispatchForm((prev) => ({ ...prev, [o.id]: { ...prev[o.id], hub: e.target.value } }))}
                              >
                                <option value="">Direct Delivery</option>
                                {(data.hubs || []).map((h: any) => (
                                  <option key={h.id} value={h.hub_name}>{h.hub_name} ({h.county})</option>
                                ))}
                              </select>
                              <button
                                onClick={() => assignDispatch(o.id)}
                                style={{ background: '#e07b2a', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: 6, fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                              >
                                Dispatch
                              </button>
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <select
                            value={o.status}
                            onChange={(e) => updateOrderStage(o.id, e.target.value)}
                            style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: '0.78rem', fontWeight: 700 }}
                          >
                            <option value="pending">pending</option>
                            <option value="confirmed">confirmed</option>
                            <option value="in_transit">in_transit</option>
                            <option value="delivered">delivered (Release Escrow)</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* M-PESA ESCROW TAB */}
          {activeNav === 'escrow' && (
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', textAlign: 'left' }}>
                <thead style={{ background: '#f9fafb', fontSize: '0.74rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                  <tr>
                    <th style={{ padding: '12px 16px' }}>Order</th>
                    <th style={{ padding: '12px 16px' }}>Buyer Phone</th>
                    <th style={{ padding: '12px 16px' }}>Seller Phone</th>
                    <th style={{ padding: '12px 16px' }}>Gross (KES)</th>
                    <th style={{ padding: '12px 16px' }}>Fee (5%)</th>
                    <th style={{ padding: '12px 16px' }}>M-Pesa Receipt</th>
                    <th style={{ padding: '12px 16px' }}>Custody Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.payments || []).length === 0 ? (
                    <tr><td colSpan={7} style={{ padding: 24, textAlign: 'center', color: '#6b7280' }}>No M-Pesa escrow records yet.</td></tr>
                  ) : data.payments.map((p: any) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>#{p.order_id}</td>
                      <td style={{ padding: '12px 16px' }}>{p.payer_phone}</td>
                      <td style={{ padding: '12px 16px' }}>{p.seller_phone}</td>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>KES {p.amount.toLocaleString()}</td>
                      <td style={{ padding: '12px 16px', color: '#166534', fontWeight: 600 }}>KES {p.platform_fee.toLocaleString()}</td>
                      <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontWeight: 700 }}>{p.mpesa_code}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={badgeStyle(p.status === 'released' ? '#dcfce7' : '#fef3c7', p.status === 'released' ? '#166534' : '#92400e')}>
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* USERS & TRUST SCORES TAB */}
          {activeNav === 'users' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                <input
                  placeholder="Search by name or +254 phone..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ border: '1px solid #d1d5db', borderRadius: 8, padding: '8px 14px', fontSize: '0.85rem', width: 280, background: '#fff' }}
                />
                {['all', 'farmer', 'agro_shop', 'supplier', 'consumer'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRoleFilter(r)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 8,
                      border: '1px solid #d1d5db',
                      background: roleFilter === r ? '#142c20' : '#fff',
                      color: roleFilter === r ? '#fff' : '#374151',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      cursor: 'pointer',
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>

              <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', textAlign: 'left' }}>
                  <thead style={{ background: '#f9fafb', fontSize: '0.74rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                    <tr>
                      <th style={{ padding: '12px 16px' }}>Full Name</th>
                      <th style={{ padding: '12px 16px' }}>Phone Number</th>
                      <th style={{ padding: '12px 16px' }}>Role</th>
                      <th style={{ padding: '12px 16px' }}>GPS Coordinates</th>
                      <th style={{ padding: '12px 16px' }}>Trust / Quality Score</th>
                      <th style={{ padding: '12px 16px' }}>Admin Moderation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u: any) => (
                      <tr key={u.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                        <td style={{ padding: '12px 16px', fontWeight: 700 }}>{u.full_name}</td>
                        <td style={{ padding: '12px 16px' }}>{u.phone_number}</td>
                        <td style={{ padding: '12px 16px' }}><span style={badgeStyle('#e0f2fe', '#075985')}>{u.role}</span></td>
                        <td style={{ padding: '12px 16px' }}>{u.has_coords ? 'GPS Verified' : 'Pending Pin'}</td>
                        <td style={{ padding: '12px 16px', fontWeight: 800, color: u.quality_score >= 85 ? '#166534' : '#b45309' }}>
                          {u.quality_score}/100
                        </td>
                        <td style={{ padding: '12px 16px', display: 'flex', gap: 6 }}>
                          <button
                            onClick={() => adjustQuality(u.id, Math.min(100, u.quality_score + 5))}
                            style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #16a34a', background: '#f0fdf4', color: '#166534', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                          >
                            +5 Verify
                          </button>
                          <button
                            onClick={() => adjustQuality(u.id, Math.max(0, u.quality_score - 10))}
                            style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #dc2626', background: '#fef2f2', color: '#991b1b', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                          >
                            -10 Flag
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MARKETPLACE CATALOG TAB */}
          {activeNav === 'products' && (
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', textAlign: 'left' }}>
                <thead style={{ background: '#f9fafb', fontSize: '0.74rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                  <tr>
                    <th style={{ padding: '12px 16px' }}>Listing</th>
                    <th style={{ padding: '12px 16px' }}>Category</th>
                    <th style={{ padding: '12px 16px' }}>Seller</th>
                    <th style={{ padding: '12px 16px' }}>Unit Price</th>
                    <th style={{ padding: '12px 16px' }}>Stock</th>
                    <th style={{ padding: '12px 16px' }}>Visibility</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.products || []).length === 0 ? (
                    <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: '#6b7280' }}>No marketplace listings found.</td></tr>
                  ) : data.products.map((p: any) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>{p.name}</td>
                      <td style={{ padding: '12px 16px' }}>{p.category}</td>
                      <td style={{ padding: '12px 16px' }}>{p.seller_name}</td>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>KES {p.price.toLocaleString()} / {p.unit}</td>
                      <td style={{ padding: '12px 16px' }}>{p.quantity_available}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <button
                          onClick={() => toggleProduct(p.id)}
                          style={{
                            padding: '5px 12px',
                            borderRadius: 6,
                            border: 'none',
                            background: p.is_available ? '#dcfce7' : '#fee2e2',
                            color: p.is_available ? '#166534' : '#991b1b',
                            fontWeight: 700,
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                          }}
                        >
                          {p.is_available ? 'Live on Market' : 'Suspended'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* AI CROP DOCTOR ALERTS TAB */}
          {activeNav === 'activity' && (
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', textAlign: 'left' }}>
                <thead style={{ background: '#f9fafb', fontSize: '0.74rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                  <tr>
                    <th style={{ padding: '12px 16px' }}>Farmer</th>
                    <th style={{ padding: '12px 16px' }}>Crop</th>
                    <th style={{ padding: '12px 16px' }}>AI Diagnosis</th>
                    <th style={{ padding: '12px 16px' }}>Model Confidence</th>
                    <th style={{ padding: '12px 16px' }}>Outbreak Severity</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.activity || []).length === 0 ? (
                    <tr><td colSpan={5} style={{ padding: 24, textAlign: 'center', color: '#6b7280' }}>No AI crop diagnoses logged yet.</td></tr>
                  ) : data.activity.map((a: any) => (
                    <tr key={a.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>{a.farmer_name}</td>
                      <td style={{ padding: '12px 16px' }}>{a.crop_type}</td>
                      <td style={{ padding: '12px 16px' }}>{a.diagnosis_name}</td>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>{a.confidence}%</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={badgeStyle(a.severity === 'High' ? '#fee2e2' : a.severity === 'Medium' ? '#fef3c7' : '#dcfce7', a.severity === 'High' ? '#991b1b' : a.severity === 'Medium' ? '#92400e' : '#166534')}>
                          {a.severity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
