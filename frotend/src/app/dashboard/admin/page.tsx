'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://fanaka-agrosmart.onrender.com';

type TabKey = 'users' | 'activity' | 'escrow' | 'logistics';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('users');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dispatchForm, setDispatchForm] = useState<Record<number, { name: string; phone: string; hub: string }>>({});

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
    if (!entry?.name || !entry?.phone) return;
    await fetch(`${API_URL}/api/admin/orders/${orderId}/dispatch`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`,
      },
      body: JSON.stringify({
        carrier_name: entry.name,
        carrier_phone: entry.phone,
        hub_name: entry.hub || '',
      }),
    });
    fetchOverview();
  };

  const updateOrderStage = async (orderId: number, status: string) => {
    await fetch(`${API_URL}/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`,
      },
      body: JSON.stringify({ status }),
    });
    fetchOverview();
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1a3a2a', color: '#fff', fontFamily: 'sans-serif', fontWeight: 600 }}>
        Loading Fanaka Admin Operations...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, color: '#991b1b', fontFamily: 'sans-serif', fontWeight: 600 }}>
        {error || 'No admin data available.'}
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f5f0e8', color: '#111827', fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}>
      <header style={{ background: '#1a3a2a', color: '#fff', padding: '20px 32px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: '#ffffff' }}>
            Fanaka <span style={{ color: '#f09448' }}>AgroSmart</span> - Admin Operations
          </h1>
          <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.75)', margin: '4px 0 0' }}>
            Registrations, AI Crop Scans, M-Pesa Escrow & Logistics Dispatch
          </p>
        </div>
        <button
          onClick={() => {
            localStorage.removeItem('fanaka_user');
            localStorage.removeItem('fanaka_token');
            localStorage.removeItem('token');
            router.push('/');
          }}
          style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}
        >
          Sign Out
        </button>
      </header>

      <main style={{ maxWidth: 1180, margin: '0 auto', padding: '28px 24px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 28 }}>
          {[
            { label: 'Farmers', value: data.counts.farmer },
            { label: 'Agro-Shops', value: data.counts.agro_shop },
            { label: 'Suppliers', value: data.counts.supplier },
            { label: 'Consumers', value: data.counts.consumer },
          ].map((item) => (
            <div key={item.label} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, padding: '18px 20px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <p style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#6b7280', margin: 0 }}>{item.label}</p>
              <p style={{ fontSize: '2rem', fontWeight: 800, color: '#1a3a2a', margin: '6px 0 0' }}>{item.value}</p>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, borderBottom: '2px solid #e5e7eb', marginBottom: 20 }}>
          {[
            { key: 'users', label: '1. Registered Users' },
            { key: 'activity', label: '2. AI & Platform Activity' },
            { key: 'escrow', label: '3. M-Pesa Escrow' },
            { key: 'logistics', label: '4. Logistics & Dispatch' },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as TabKey)}
                style={{
                  padding: '10px 16px',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  border: 'none',
                  borderBottom: active ? '3px solid #e07b2a' : '3px solid transparent',
                  background: active ? '#fff' : 'transparent',
                  color: active ? '#1a3a2a' : '#6b7280',
                  borderRadius: '8px 8px 0 0',
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'users' && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', textAlign: 'left' }}>
              <thead style={{ background: '#f9fafb', fontSize: '0.75rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                <tr>
                  <th style={{ padding: '12px 16px' }}>Full Name</th>
                  <th style={{ padding: '12px 16px' }}>Phone Number</th>
                  <th style={{ padding: '12px 16px' }}>Role</th>
                  <th style={{ padding: '12px 16px' }}>Quality Score</th>
                  <th style={{ padding: '12px 16px' }}>GPS Pin</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u: any) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600 }}>{u.full_name}</td>
                    <td style={{ padding: '12px 16px' }}>{u.phone_number}</td>
                    <td style={{ padding: '12px 16px', textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 700, color: '#2d5c3e' }}>{u.role}</td>
                    <td style={{ padding: '12px 16px' }}>{u.quality_score}/100</td>
                    <td style={{ padding: '12px 16px' }}>{u.has_coords ? 'Pinned' : 'No GPS'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'activity' && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', textAlign: 'left' }}>
              <thead style={{ background: '#f9fafb', fontSize: '0.75rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                <tr>
                  <th style={{ padding: '12px 16px' }}>Farmer</th>
                  <th style={{ padding: '12px 16px' }}>Crop</th>
                  <th style={{ padding: '12px 16px' }}>Diagnosis</th>
                  <th style={{ padding: '12px 16px' }}>Confidence</th>
                  <th style={{ padding: '12px 16px' }}>Severity</th>
                </tr>
              </thead>
              <tbody>
                {data.activity.length === 0 ? (
                  <tr><td colSpan={5} style={{ padding: 20, color: '#6b7280', textAlign: 'center' }}>No AI crop scans logged yet.</td></tr>
                ) : data.activity.map((a: any) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600 }}>{a.farmer_name}</td>
                    <td style={{ padding: '12px 16px' }}>{a.crop_type}</td>
                    <td style={{ padding: '12px 16px' }}>{a.diagnosis_name}</td>
                    <td style={{ padding: '12px 16px' }}>{a.confidence}%</td>
                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#b45309' }}>{a.severity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'escrow' && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', textAlign: 'left' }}>
              <thead style={{ background: '#f9fafb', fontSize: '0.75rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                <tr>
                  <th style={{ padding: '12px 16px' }}>Order</th>
                  <th style={{ padding: '12px 16px' }}>Buyer Phone</th>
                  <th style={{ padding: '12px 16px' }}>Seller Phone</th>
                  <th style={{ padding: '12px 16px' }}>Amount (KES)</th>
                  <th style={{ padding: '12px 16px' }}>M-Pesa Code</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: 20, color: '#6b7280', textAlign: 'center' }}>No M-Pesa escrow transactions yet.</td></tr>
                ) : data.payments.map((p: any) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600 }}>#{p.order_id}</td>
                    <td style={{ padding: '12px 16px' }}>{p.payer_phone}</td>
                    <td style={{ padding: '12px 16px' }}>{p.seller_phone}</td>
                    <td style={{ padding: '12px 16px', fontWeight: 700 }}>{p.amount}</td>
                    <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: '0.8rem' }}>{p.mpesa_code}</td>
                    <td style={{ padding: '12px 16px', textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 700, color: '#2d5c3e' }}>{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'logistics' && (
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflowX: 'auto', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', textAlign: 'left' }}>
              <thead style={{ background: '#f9fafb', fontSize: '0.75rem', textTransform: 'uppercase', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                <tr>
                  <th style={{ padding: '12px 16px' }}>Order</th>
                  <th style={{ padding: '12px 16px' }}>Produce / Input</th>
                  <th style={{ padding: '12px 16px' }}>Buyer</th>
                  <th style={{ padding: '12px 16px' }}>Carrier & Hub Assignment</th>
                  <th style={{ padding: '12px 16px' }}>Stage</th>
                </tr>
              </thead>
              <tbody>
                {data.logistics.length === 0 ? (
                  <tr><td colSpan={5} style={{ padding: 20, color: '#6b7280', textAlign: 'center' }}>No orders awaiting dispatch.</td></tr>
                ) : data.logistics.map((o: any) => (
                  <tr key={o.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600 }}>#{o.id}</td>
                    <td style={{ padding: '12px 16px' }}>{o.product_name} ({o.quantity})</td>
                    <td style={{ padding: '12px 16px' }}>{o.buyer_name} ({o.buyer_phone})</td>
                    <td style={{ padding: '12px 16px' }}>
                      {o.notes ? (
                        <span style={{ fontSize: '0.82rem', fontWeight: 500, color: '#1f2937' }}>{o.notes}</span>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          <input
                            placeholder="Rider name"
                            style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: '0.78rem' }}
                            onChange={(e) =>
                              setDispatchForm((prev) => ({
                                ...prev,
                                [o.id]: { ...prev[o.id], name: e.target.value },
                              }))
                            }
                          />
                          <input
                            placeholder="07..."
                            style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: '0.78rem', width: 96 }}
                            onChange={(e) =>
                              setDispatchForm((prev) => ({
                                ...prev,
                                [o.id]: { ...prev[o.id], phone: e.target.value },
                              }))
                            }
                          />
                          <select
                            style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: '0.78rem' }}
                            onChange={(e) =>
                              setDispatchForm((prev) => ({
                                ...prev,
                                [o.id]: { ...prev[o.id], hub: e.target.value },
                              }))
                            }
                          >
                            <option value="">Direct Delivery</option>
                            {data.hubs.map((h: any) => (
                              <option key={h.id} value={h.hub_name}>
                                {h.hub_name} ({h.county})
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={() => assignDispatch(o.id)}
                            style={{ background: '#1a3a2a', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: 6, fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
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
                        style={{ border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: '0.78rem', fontWeight: 600 }}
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
        )}
      </main>
    </div>
  );
}
