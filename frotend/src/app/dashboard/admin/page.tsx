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
      <div className="min-h-screen flex items-center justify-center bg-[#1a3a2a] text-white font-semibold">
        Loading Fanaka Admin Operations...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-red-700 font-semibold">
        {error || 'No admin data available.'}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-black text-green-900">Fanaka AgroSmart — Admin Operations</h1>
          <p className="text-sm text-gray-600">Registrations, AI Crop Scans, M-Pesa Escrow & Logistics Dispatch</p>
        </div>
        <button
          onClick={() => {
            localStorage.removeItem('fanaka_user');
            localStorage.removeItem('fanaka_token');
            localStorage.removeItem('token');
            router.push('/');
          }}
          className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold"
        >
          Sign Out
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Farmers', value: data.counts.farmer },
          { label: 'Agro-Shops', value: data.counts.agro_shop },
          { label: 'Suppliers', value: data.counts.supplier },
          { label: 'Consumers', value: data.counts.consumer },
        ].map((item) => (
          <div key={item.label} className="bg-white border rounded-xl p-4 shadow-sm">
            <p className="text-xs font-bold uppercase text-gray-500">{item.label}</p>
            <p className="text-3xl font-black text-green-800 mt-1">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b">
        {[
          { key: 'users', label: '1. Registered Users' },
          { key: 'activity', label: '2. AI & Platform Activity' },
          { key: 'escrow', label: '3. M-Pesa Escrow' },
          { key: 'logistics', label: '4. Logistics & Dispatch' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as TabKey)}
            className={`px-4 py-2 text-sm font-bold border-b-2 transition ${
              activeTab === tab.key
                ? 'border-green-700 text-green-800'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'users' && (
        <div className="bg-white border rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="p-3">Full Name</th>
                <th className="p-3">Phone Number</th>
                <th className="p-3">Role</th>
                <th className="p-3">Quality Score</th>
                <th className="p-3">GPS Pin</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.users.map((u: any) => (
                <tr key={u.id}>
                  <td className="p-3 font-semibold">{u.full_name}</td>
                  <td className="p-3">{u.phone_number}</td>
                  <td className="p-3 uppercase text-xs font-bold text-green-700">{u.role}</td>
                  <td className="p-3">{u.quality_score}/100</td>
                  <td className="p-3">{u.has_coords ? 'Pinned' : 'No GPS'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'activity' && (
        <div className="bg-white border rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="p-3">Farmer</th>
                <th className="p-3">Crop</th>
                <th className="p-3">Diagnosis</th>
                <th className="p-3">Confidence</th>
                <th className="p-3">Severity</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.activity.map((a: any) => (
                <tr key={a.id}>
                  <td className="p-3 font-semibold">{a.farmer_name}</td>
                  <td className="p-3">{a.crop_type}</td>
                  <td className="p-3">{a.diagnosis_name}</td>
                  <td className="p-3">{a.confidence}%</td>
                  <td className="p-3 font-bold text-amber-700">{a.severity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'escrow' && (
        <div className="bg-white border rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="p-3">Order</th>
                <th className="p-3">Buyer Phone</th>
                <th className="p-3">Seller Phone</th>
                <th className="p-3">Amount (KES)</th>
                <th className="p-3">M-Pesa Code</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.payments.map((p: any) => (
                <tr key={p.id}>
                  <td className="p-3 font-semibold">#{p.order_id}</td>
                  <td className="p-3">{p.payer_phone}</td>
                  <td className="p-3">{p.seller_phone}</td>
                  <td className="p-3 font-bold">{p.amount}</td>
                  <td className="p-3 font-mono text-xs">{p.mpesa_code}</td>
                  <td className="p-3 uppercase text-xs font-bold text-green-700">{p.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'logistics' && (
        <div className="bg-white border rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="p-3">Order</th>
                <th className="p-3">Produce / Input</th>
                <th className="p-3">Buyer</th>
                <th className="p-3">Carrier & Hub Assignment</th>
                <th className="p-3">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.logistics.map((o: any) => (
                <tr key={o.id}>
                  <td className="p-3 font-semibold">#{o.id}</td>
                  <td className="p-3">{o.product_name} ({o.quantity})</td>
                  <td className="p-3">{o.buyer_name} ({o.buyer_phone})</td>
                  <td className="p-3">
                    {o.notes ? (
                      <span className="text-xs font-medium text-gray-800">{o.notes}</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        <input
                          placeholder="Rider name"
                          className="border rounded px-2 py-1 text-xs text-gray-900"
                          onChange={(e) =>
                            setDispatchForm((prev) => ({
                              ...prev,
                              [o.id]: { ...prev[o.id], name: e.target.value },
                            }))
                          }
                        />
                        <input
                          placeholder="07..."
                          className="border rounded px-2 py-1 text-xs w-24 text-gray-900"
                          onChange={(e) =>
                            setDispatchForm((prev) => ({
                              ...prev,
                              [o.id]: { ...prev[o.id], phone: e.target.value },
                            }))
                          }
                        />
                        <select
                          className="border rounded px-2 py-1 text-xs text-gray-900"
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
                          className="bg-green-700 text-white px-2.5 py-1 rounded text-xs font-bold"
                        >
                          Dispatch
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="p-3">
                    <select
                      value={o.status}
                      onChange={(e) => updateOrderStage(o.id, e.target.value)}
                      className="border rounded px-2 py-1 text-xs font-semibold text-gray-900"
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
    </div>
  );
}
