import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, type BusinessSummary } from '../context/AuthContext.tsx';
import { MODULES_CATALOG, PERMISSION_GROUPS } from '../shared/businessConfig.ts';
import { formatDateTimeId } from '../shared/format.ts';
import { Icon } from '../components/Icon.tsx';

export const UsersEmployeesPage: React.FC<{ business: BusinessSummary }> = ({ business }) => {
  const { apiFetch } = useAuth();
  const [tab, setTab] = useState<'users' | 'roles' | 'employees' | 'audit'>('users');
  const [members, setMembers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  // User modal
  const [showUserModal, setShowUserModal] = useState(false);
  const [editMember, setEditMember] = useState<any | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uRoleId, setURoleId] = useState('');
  const [uBranchMode, setUBranchMode] = useState<'all' | 'specific'>('all');
  const [uBranches, setUBranches] = useState<string[]>([]);
  const [uWarehouses, setUWarehouses] = useState<string[]>([]);
  const [uModules, setUModules] = useState<string[] | null>(null);
  const [uPin, setUPin] = useState('');

  // Role modal
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editRole, setEditRole] = useState<any | null>(null);
  const [rName, setRName] = useState('');
  const [rDesc, setRDesc] = useState('');
  const [rPerms, setRPerms] = useState<string[]>([]);

  // Employee modal
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [eName, setEName] = useState('');
  const [ePos, setEPos] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eComm, setEComm] = useState(0);

  const perms = new Set(business.role?.permissions || []);
  const can = (p: string) => business.isOwner || perms.has('*') || perms.has(p);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [uData, aData] = await Promise.all([
        apiFetch(`/api/businesses/${business.id}/users`),
        apiFetch(`/api/businesses/${business.id}/audit-logs`),
      ]);
      setMembers(uData.members || []);
      setRoles(uData.roles || []);
      setEmployees(uData.employees || []);
      setAuditLogs(aData.auditLogs || []);
      if (uData.roles?.length && !uRoleId) {
        const cashier = uData.roles.find((r: any) => r.slug === 'cashier') || uData.roles[0];
        setURoleId(cashier.id);
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat manajemen pengguna.');
    }
  }, [apiFetch, business.id]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreateUser = () => {
    setEditMember(null);
    setUName('');
    setUEmail('');
    setUUsername('');
    setUPhone('');
    const cashier = roles.find((r) => r.slug === 'cashier') || roles[0];
    setURoleId(cashier?.id || '');
    setUBranchMode('all');
    setUBranches([]);
    setUWarehouses([]);
    setUModules(null);
    setUPin('');
    setShowUserModal(true);
  };

  const openEditUser = (m: any) => {
    setEditMember(m);
    setUName(m.name);
    setUEmail(m.email);
    setUUsername(m.username || '');
    setUPhone(m.phone || '');
    setURoleId(m.roleId);
    setUBranchMode(m.branchAccessMode === 'specific' ? 'specific' : 'all');
    setUBranches(m.allowedBranchIds || []);
    setUWarehouses(m.allowedWarehouseIds || []);
    setUModules(m.allowedModules ?? null);
    setUPin('');
    setShowUserModal(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editMember) {
        await apiFetch(`/api/businesses/${business.id}/users/${editMember.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: uName,
            username: uUsername,
            phone: uPhone,
            roleId: editMember.isProtectedOwner ? undefined : uRoleId,
            branchAccessMode: uBranchMode,
            allowedBranchIds: uBranches,
            allowedWarehouseIds: uWarehouses,
            allowedModules: uModules,
            pin: uPin || undefined,
          }),
        });
      } else {
        await apiFetch(`/api/businesses/${business.id}/users`, {
          method: 'POST',
          body: JSON.stringify({
            name: uName,
            email: uEmail,
            username: uUsername,
            phone: uPhone,
            roleId: uRoleId,
            branchAccessMode: uBranchMode,
            allowedBranchIds: uBranches,
            allowedWarehouseIds: uWarehouses,
            allowedModules: uModules,
            pin: uPin || undefined,
          }),
        });
      }
      setShowUserModal(false);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan pengguna.');
    }
  };

  const toggleMemberStatus = async (m: any) => {
    try {
      const nextStatus = m.status === 'active' ? 'inactive' : 'active';
      await apiFetch(`/api/businesses/${business.id}/users/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const revokeMemberSession = async (m: any) => {
    try {
      await apiFetch(`/api/businesses/${business.id}/users/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ revokeSession: true }),
      });
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/businesses/${business.id}/roles`, {
        method: 'POST',
        body: JSON.stringify({
          roleId: editRole?.id,
          name: rName,
          description: rDesc,
          permissions: rPerms,
        }),
      });
      setShowRoleModal(false);
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/businesses/${business.id}/employees`, {
        method: 'POST',
        body: JSON.stringify({
          branchId: business.branches[0]?.id,
          name: eName,
          position: ePos,
          phone: ePhone,
          commissionRate: Number(eComm) || 0,
        }),
      });
      setEName('');
      setEPos('');
      setEPhone('');
      setShowEmpModal(false);
      await load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
          {[
            { id: 'users', label: 'Manajemen Pengguna' },
            { id: 'roles', label: 'Peran & Matriks Izin' },
            { id: 'employees', label: 'Pegawai' },
            { id: 'audit', label: 'Log Audit' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                tab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {tab === 'users' && can('users.create') && (
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
            >
              <Icon name="person_add" className="text-[16px]" />
              <span>Tambah Pengguna</span>
            </button>
          )}
          {tab === 'roles' && can('users.manage_roles') && (
            <button
              type="button"
              onClick={() => {
                setEditRole(null);
                setRName('');
                setRDesc('');
                setRPerms(['pos.view', 'pos.create', 'products.view']);
                setShowRoleModal(true);
              }}
              className="px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
            >
              + Buat Peran Kustom
            </button>
          )}
          {tab === 'employees' && can('employees.manage') && (
            <button
              type="button"
              onClick={() => setShowEmpModal(true)}
              className="px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-md cursor-pointer"
            >
              + Tambah Pegawai
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 rounded-md">
          {error}
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Nama &amp; Username</th>
                <th className="text-left px-4 py-3 font-medium">Email</th>
                <th className="text-left px-4 py-3 font-medium">Peran</th>
                <th className="text-left px-4 py-3 font-medium">Akses Cabang</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Terakhir Login</th>
                <th className="text-right px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900 dark:text-white">{m.name}</div>
                    <div className="text-[11px] text-slate-400">@{m.username || '-'}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{m.email}</td>
                  <td className="px-4 py-3 font-medium">
                    {m.roleName} {m.isProtectedOwner ? '(Dilindungi)' : ''}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {m.branchAccessMode === 'all' ? 'Semua Cabang' : `${(m.allowedBranchIds || []).length} Cabang`}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        m.status === 'active'
                          ? 'text-emerald-600 font-medium'
                          : m.status === 'invited'
                          ? 'text-amber-600 font-medium'
                          : 'text-red-600 font-medium'
                      }
                    >
                      {m.status === 'active'
                        ? 'Aktif'
                        : m.status === 'invited'
                        ? 'Menunggu Undangan'
                        : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono-num text-slate-500">
                    {m.lastLoginAt ? formatDateTimeId(m.lastLoginAt) : '-'}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    {can('users.update') && (
                      <button
                        type="button"
                        onClick={() => openEditUser(m)}
                        className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Atur Akses
                      </button>
                    )}
                    {!m.isProtectedOwner && can('users.deactivate') && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleMemberStatus(m)}
                          className="text-amber-600 hover:underline cursor-pointer"
                        >
                          {m.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => revokeMemberSession(m)}
                          className="text-red-600 hover:underline cursor-pointer"
                        >
                          Cabut Sesi
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'roles' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Nama Peran</th>
                <th className="text-left px-4 py-3 font-medium">Deskripsi</th>
                <th className="text-right px-4 py-3 font-medium">Jumlah Izin</th>
                <th className="text-right px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {roles.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium">
                    {r.name} {r.isProtectedOwner ? '· Pemilik Akun' : ''}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{r.description || '-'}</td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    {r.isProtectedOwner ? 'Penuh' : `${(r.permissions || []).length} izin`}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!r.isProtectedOwner && can('users.manage_roles') && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditRole(r);
                          setRName(r.name);
                          setRDesc(r.description || '');
                          setRPerms(r.permissions || []);
                          setShowRoleModal(true);
                        }}
                        className="text-blue-600 hover:underline cursor-pointer"
                      >
                        Ubah Matriks Izin
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'employees' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Nama Pegawai</th>
                <th className="text-left px-4 py-3 font-medium">Jabatan</th>
                <th className="text-left px-4 py-3 font-medium">Telepon</th>
                <th className="text-right px-4 py-3 font-medium">Komisi (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {employees.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    Belum ada data pegawai.
                  </td>
                </tr>
              ) : (
                employees.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-medium">{e.name}</td>
                    <td className="px-4 py-3">{e.position || '-'}</td>
                    <td className="px-4 py-3 font-mono-num">{e.phone || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono-num">{e.commissionRate}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="text-left px-4 py-3 font-medium">Waktu</th>
                <th className="text-left px-4 py-3 font-medium">Aktor</th>
                <th className="text-left px-4 py-3 font-medium">Aksi</th>
                <th className="text-left px-4 py-3 font-medium">Entitas</th>
                <th className="text-left px-4 py-3 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-mono-num text-slate-500">{formatDateTimeId(l.createdAt)}</td>
                  <td className="px-4 py-2.5 font-medium">{l.actorName || 'Sistem'}</td>
                  <td className="px-4 py-2.5">{l.action}</td>
                  <td className="px-4 py-2.5 text-slate-500">{l.entity}</td>
                  <td className="px-4 py-2.5 font-mono-num text-[11px] text-slate-500">
                    {JSON.stringify(l.metadata || {})}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* User Add / Access Control Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUser}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-display text-sm font-semibold">
              {editMember ? `Atur Akses · ${editMember.name}` : 'Tambah / Undang Pengguna Baru'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 text-slate-500">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              {!editMember && (
                <div>
                  <label className="block mb-1 text-slate-500">Email Google Pengguna *</label>
                  <input
                    type="email"
                    required
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                </div>
              )}
              <div>
                <label className="block mb-1 text-slate-500">Username</label>
                <input
                  type="text"
                  value={uUsername}
                  onChange={(e) => setUUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-500">Nomor Telepon</label>
                <input
                  type="text"
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
              {!editMember?.isProtectedOwner && (
                <div>
                  <label className="block mb-1 text-slate-500">Peran (Role)</label>
                  <select
                    value={uRoleId}
                    onChange={(e) => setURoleId(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    {roles.filter((r) => !r.isProtectedOwner).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block mb-1 text-slate-500">PIN Kasir (4-8 digit, opsional)</label>
                <input
                  type="password"
                  value={uPin}
                  onChange={(e) => setUPin(e.target.value)}
                  placeholder={editMember?.hasPin ? 'Kosongkan jika tidak diubah' : 'Opsional'}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>

            {!editMember?.isProtectedOwner && (
              <>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <label className="block font-medium">Akses Cabang &amp; Gudang</label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={uBranchMode === 'all'}
                        onChange={() => setUBranchMode('all')}
                      />
                      <span>Semua Cabang</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={uBranchMode === 'specific'}
                        onChange={() => setUBranchMode('specific')}
                      />
                      <span>Cabang Tertentu</span>
                    </label>
                  </div>
                  {uBranchMode === 'specific' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {business.branches.map((br) => (
                        <label key={br.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={uBranches.includes(br.id)}
                            onChange={() =>
                              setUBranches((prev) =>
                                prev.includes(br.id) ? prev.filter((x) => x !== br.id) : [...prev, br.id]
                              )
                            }
                          />
                          <span>{br.name}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-medium">Pembatasan Modul (Opsional)</label>
                    <button
                      type="button"
                      onClick={() =>
                        setUModules((prev) =>
                          prev === null ? [...business.enabledModules] : null
                        )
                      }
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      {uModules === null ? 'Batasi per modul' : 'Izinkan semua modul aktif'}
                    </button>
                  </div>
                  {uModules !== null && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {MODULES_CATALOG.filter((m) => business.enabledModules.includes(m.key)).map((m) => (
                        <label key={m.key} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={uModules.includes(m.key)}
                            onChange={() =>
                              setUModules((prev) =>
                                prev
                                  ? prev.includes(m.key)
                                    ? prev.filter((k) => k !== m.key)
                                    : [...prev, m.key]
                                  : [m.key]
                              )
                            }
                          />
                          <span>{m.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setShowUserModal(false)} className="px-3 py-1.5 border rounded-md cursor-pointer">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan Pengaturan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Role & Granular Permission Matrix Modal */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRole}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-3xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-display text-sm font-semibold">
              {editRole ? `Ubah Peran · ${editRole.name}` : 'Buat Peran Kustom & Matriks Izin'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={rName}
                onChange={(e) => setRName(e.target.value)}
                placeholder="Nama peran (contoh: Kasir Senior)"
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
              <input
                type="text"
                value={rDesc}
                onChange={(e) => setRDesc(e.target.value)}
                placeholder="Deskripsi singkat"
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>

            <div className="space-y-4 pt-2">
              {PERMISSION_GROUPS.map((grp) => (
                <div key={grp.group} className="border border-slate-200 dark:border-slate-800 rounded-md p-3">
                  <div className="font-semibold text-slate-900 dark:text-white mb-2">{grp.label}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {grp.permissions.map((perm) => (
                      <label key={perm.key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rPerms.includes(perm.key)}
                          onChange={() =>
                            setRPerms((prev) =>
                              prev.includes(perm.key)
                                ? prev.filter((k) => k !== perm.key)
                                : [...prev, perm.key]
                            )
                          }
                        />
                        <span>{perm.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowRoleModal(false)} className="px-3 py-1.5 border rounded-md cursor-pointer">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan Peran
              </button>
            </div>
          </form>
        </div>
      )}

      {showEmpModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEmployee}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-sm p-6 space-y-3 text-xs"
          >
            <h3 className="font-display text-sm font-semibold">Tambah Pegawai Baru</h3>
            <input
              type="text"
              required
              value={eName}
              onChange={(e) => setEName(e.target.value)}
              placeholder="Nama pegawai *"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={ePos}
              onChange={(e) => setEPos(e.target.value)}
              placeholder="Jabatan (contoh: Mekanik, Kapster, Barista)"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <input
              type="text"
              value={ePhone}
              onChange={(e) => setEPhone(e.target.value)}
              placeholder="Telepon"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <div>
              <label className="block mb-1 text-slate-500">Komisi (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={eComm}
                onChange={(e) => setEComm(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono-num bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowEmpModal(false)} className="px-3 py-1.5 border rounded-md cursor-pointer">
                Batal
              </button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-md cursor-pointer">
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
