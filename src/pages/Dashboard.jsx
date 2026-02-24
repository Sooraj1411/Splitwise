import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabaseClient';
import { calculateBalances } from '../services/expenseService';
import {
    LayoutDashboard,
    Users,
    PlusCircle,
    UserCircle,
    LogOut,
    ChevronRight,
    Plus,
    Bell,
    Search,
    Wallet,
    TrendingDown,
    TrendingUp,
    Receipt,
    X,
    Link,
    Mail,
    Check,
    Copy,
    MoreVertical,
    Share2,
    Loader2,
    Menu
} from 'lucide-react';

const Dashboard = () => {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');
    const [createLoading, setCreateLoading] = useState(false);
    const [totalOwes, setTotalOwes] = useState(0);
    const [totalOwed, setTotalOwed] = useState(0);
    const [balance, setBalance] = useState(0);
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [selectedGroup, setSelectedGroup] = useState(null);
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteLoading, setInviteLoading] = useState(false);
    const [copySuccess, setCopySuccess] = useState(null);
    const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard', 'groups', 'expenses'
    const [allExpenses, setAllExpenses] = useState([]);
    const [expensesLoading, setExpensesLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    const fetchGroups = async (userId) => {
        const { data, error } = await supabase
            .from('group_members')
            .select('group_id, groups(name, id, created_at)')
            .eq('profile_id', userId);

        if (!error && data) {
            const fetchedGroups = data.map(item => ({
                ...item.groups,
                role: item.role,
                status: item.status
            }));
            setGroups(fetchedGroups);

            const enhancedGroups = [];
            let totalOwedVal = 0;
            let totalOwesVal = 0;
            for (const group of fetchedGroups) {
                const b = await calculateBalances(group.id, userId);
                totalOwedVal += b.totalOwed;
                totalOwesVal += b.totalOwes;
                enhancedGroups.push({
                    ...group,
                    balance: b.balance,
                    totalOwed: b.totalOwed,
                    totalOwes: b.totalOwes
                });
            }

            setGroups(enhancedGroups);
            setTotalOwed(totalOwedVal);
            setTotalOwes(totalOwesVal);
            setBalance(totalOwedVal - totalOwesVal);
        }
    };

    const fetchAllExpenses = async (userId) => {
        setExpensesLoading(true);
        try {
            // Get all group IDs user is in
            const { data: memberData } = await supabase
                .from('group_members')
                .select('group_id')
                .eq('profile_id', userId);

            const groupIds = memberData?.map(m => m.group_id) || [];

            if (groupIds.length === 0) {
                setAllExpenses([]);
                return;
            }

            // Get all expenses for these groups
            const { data: expenseData } = await supabase
                .from('expenses')
                .select('*, groups(name), profiles:created_by(full_name, avatar_url)')
                .in('group_id', groupIds)
                .order('created_at', { ascending: false });

            setAllExpenses(expenseData || []);
        } finally {
            setExpensesLoading(false);
        }
    };

    useEffect(() => {
        const getUserData = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            setUser(user);

            if (user) {
                await fetchGroups(user.id);
                await fetchAllExpenses(user.id);
            }
            setLoading(false);
        };

        getUserData();
    }, []);

    const handleLogout = async () => {
        await supabase.auth.signOut();
        window.location.href = '/login';
    };

    const handleCreateGroup = async (e) => {
        e.preventDefault();
        if (!newGroupName.trim()) return;

        setCreateLoading(true);
        try {
            // 1. Create the group
            const { data: groupData, error: groupError } = await supabase
                .from('groups')
                .insert([{ name: newGroupName, created_by: user.id }])
                .select()
                .single();

            if (groupError) throw groupError;

            // 2. Add creator as an admin member
            const { error: memberError } = await supabase
                .from('group_members')
                .insert([{
                    group_id: groupData.id,
                    profile_id: user.id,
                    status: 'joined',
                    role: 'admin'
                }]);

            if (memberError) throw memberError;

            setNewGroupName('');
            setShowCreateModal(false);
            await fetchGroups(user.id);
        } catch (error) {
            alert(error.message);
        } finally {
            setCreateLoading(false);
        }
    };

    const generateInviteLink = (groupId) => {
        const link = `${window.location.origin}/join/${groupId}`;
        navigator.clipboard.writeText(link);
        setCopySuccess(groupId);
        setTimeout(() => setCopySuccess(null), 2000);
    };

    const handleSendInvite = async (e) => {
        e.preventDefault();
        if (!inviteEmail.trim() || !selectedGroup) return;

        setInviteLoading(true);
        try {
            const { data: profileData, error: profileError } = await supabase
                .from('profiles')
                .select('id')
                .eq('email', inviteEmail)
                .single();

            if (profileError) {
                throw new Error("User not found. They must sign up for Likewise first!");
            }

            const { error: inviteError } = await supabase
                .from('group_members')
                .insert([{
                    group_id: selectedGroup.id,
                    profile_id: profileData.id,
                    status: 'invited',
                    role: 'member'
                }]);

            if (inviteError) throw inviteError;

            alert(`Invite sent to ${inviteEmail}!`);
            setInviteEmail('');
            setShowInviteModal(false);
        } catch (error) {
            alert(error.message);
        } finally {
            setInviteLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen bg-[#0A0A0A] text-white font-sans overflow-hidden">
            {/* Sidebar Overlay for Mobile */}
            {isSidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside className={`fixed inset-y-0 left-0 w-64 border-r border-white/5 bg-[#0F0F0F] z-50 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="p-6 h-full flex flex-col">
                    <div className="flex items-center justify-between mb-10">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center font-bold text-dark shadow-lg shadow-primary/20">L</div>
                            <span className="text-xl font-bold tracking-tight">Likewise</span>
                        </div>
                        <button onClick={() => setIsSidebarOpen(false)} className="md:hidden text-white/40 hover:text-white">
                            <X className="w-6 h-6" />
                        </button>
                    </div>

                    <nav className="space-y-1">
                        <button
                            onClick={() => { setActiveTab('dashboard'); setIsSidebarOpen(false); }}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition ${activeTab === 'dashboard' ? 'bg-primary/10 text-primary border-l-4 border-primary' : 'text-white/50 hover:bg-white/5 hover:text-white'}`}
                        >
                            <LayoutDashboard className="w-5 h-5" />
                            <span className="font-medium">Dashboard</span>
                        </button>
                        <button
                            onClick={() => { setActiveTab('groups'); setIsSidebarOpen(false); }}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition ${activeTab === 'groups' ? 'bg-primary/10 text-primary border-l-4 border-primary' : 'text-white/50 hover:bg-white/5 hover:text-white'}`}
                        >
                            <Users className="w-5 h-5" />
                            <span className="font-medium">Groups</span>
                        </button>
                        <button
                            onClick={() => { setActiveTab('expenses'); setIsSidebarOpen(false); }}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition ${activeTab === 'expenses' ? 'bg-primary/10 text-primary border-l-4 border-primary' : 'text-white/50 hover:bg-white/5 hover:text-white'}`}
                        >
                            <Receipt className="w-5 h-5" />
                            <span className="font-medium">Expenses</span>
                        </button>
                    </nav>

                    <div className="mt-auto pt-6 border-t border-white/5">
                        <button
                            onClick={handleLogout}
                            className="w-full flex items-center gap-3 px-4 py-3 text-white/50 hover:text-red-400 transition"
                        >
                            <LogOut className="w-5 h-5" />
                            <span className="font-medium">Logout</span>
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto">
                <header className="border-b border-white/5 bg-[#0F0F0F] px-4 md:px-8 py-4 flex items-center justify-between sticky top-0 z-10 backdrop-blur-md">
                    <div className="flex items-center gap-4 w-full max-w-xl">
                        <button
                            onClick={() => setIsSidebarOpen(true)}
                            className="p-2 mr-2 rounded-lg bg-white/5 border border-white/10 md:hidden hover:bg-white/10 transition"
                        >
                            <Menu className="w-5 h-5" />
                        </button>
                        <div className="flex items-center gap-4 bg-white/5 px-4 py-2 rounded-xl border border-white/10 w-full group focus-within:ring-2 focus-within:ring-primary/50 transition">
                            <Search className="w-5 h-5 text-white/40 group-focus-within:text-primary transition" />
                            <input
                                type="text"
                                placeholder="Search..."
                                className="bg-transparent border-none focus:outline-none w-full text-sm"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-6">
                        <button className="relative w-10 h-10 rounded-full bg-white/5 flex items-center justify-center border border-white/10 hover:bg-white/10 transition">
                            <Bell className="w-5 h-5 text-white/70" />
                            <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border border-[#0A0A0A]"></span>
                        </button>
                        <div className="flex items-center gap-4 pl-4 border-l border-white/10 ml-2">
                            <div className="text-right hidden sm:block">
                                <p className="text-sm font-medium">{user?.user_metadata?.full_name || 'User'}</p>
                                <p className="text-xs text-white/40">{user?.email}</p>
                            </div>
                            <div className="w-10 h-10 rounded-full bg-secondary/20 border border-secondary/30 flex items-center justify-center overflow-hidden">
                                <UserCircle className="w-8 h-8 text-secondary" />
                            </div>
                            <button
                                onClick={handleLogout}
                                className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition group"
                                title="Logout"
                            >
                                <LogOut className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </header>

                <div className="max-w-[1600px] mx-auto p-4 md:p-10 pb-24">
                    {activeTab === 'dashboard' && (
                        <>
                            {/* Welcome & Balance */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8 mt-4">
                                <div className="lg:col-span-2 p-8 rounded-3xl bg-gradient-to-br from-primary/20 to-secondary/10 border border-white/10 relative overflow-hidden group">
                                    <div className="relative z-10 text-left">
                                        <h2 className="text-3xl font-bold mb-2">Welcome back, {user?.user_metadata?.full_name?.split(' ')[0] || 'friend'}!</h2>
                                        <p className="text-white/60 mb-6 max-w-md">Start splitting expenses with your friends today.</p>
                                        <button
                                            onClick={() => setShowCreateModal(true)}
                                            className="bg-primary text-dark font-bold px-6 py-3 rounded-xl hover:bg-white transition flex items-center gap-2"
                                        >
                                            <PlusCircle className="w-5 h-5" />
                                            Create New Group
                                        </button>
                                    </div>
                                    <Wallet className="absolute right-[-20px] bottom-[-20px] w-64 h-64 text-white/5 group-hover:rotate-12 transition-transform duration-700" />
                                </div>

                                <div className="p-8 rounded-3xl bg-white/5 border border-white/10 flex flex-col justify-between text-left">
                                    <div>
                                        <p className="text-white/40 text-sm font-medium uppercase tracking-wider mb-1">Total Balance</p>
                                        <h3 className={`text-4xl font-bold ${balance > 0 ? 'text-primary' : balance < 0 ? 'text-red-500' : 'text-white/60'}`}>
                                            {balance > 0 ? `+ Rs ${balance.toFixed(2)}` : balance < 0 ? `- Rs ${Math.abs(balance).toFixed(2)}` : 'Rs 0.00'}
                                        </h3>
                                        <p className="text-[10px] text-white/20 font-bold mt-1 uppercase tracking-tighter">
                                            {balance === 0 ? 'Overall Settled' : balance > 0 ? 'Net Owed to you' : 'Net you owe'}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-4 mt-6">
                                        <div className="flex-1 bg-green-500/10 p-3 rounded-2xl border border-green-500/10">
                                            <p className="text-[10px] text-green-500 font-bold uppercase tracking-tight">You are owed</p>
                                            <div className="flex items-center gap-1">
                                                <TrendingUp className="w-4 h-4 text-green-500" />
                                                <span className="font-bold text-lg text-green-400">Rs {totalOwed.toFixed(2)}</span>
                                            </div>
                                        </div>
                                        <div className="flex-1 bg-red-500/10 p-3 rounded-2xl border border-red-500/10">
                                            <p className="text-[10px] text-red-500 font-bold uppercase tracking-tight">You owe</p>
                                            <div className="flex items-center gap-1">
                                                <TrendingDown className="w-4 h-4 text-red-500" />
                                                <span className="font-bold text-lg text-red-400">Rs {totalOwes.toFixed(2)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-xl font-bold italic">Recent Activity</h3>
                                <button onClick={() => setActiveTab('expenses')} className="text-primary text-xs font-bold flex items-center gap-1 hover:underline">
                                    Full History <ChevronRight className="w-3 h-3" />
                                </button>
                            </div>

                            <div className="space-y-3 mb-10">
                                {allExpenses.slice(0, 3).map(expense => (
                                    <div
                                        key={expense.id}
                                        onClick={() => navigate(`/group/${expense.group_id}`)}
                                        className="p-4 rounded-2xl bg-[#0F0F0F] border border-white/5 hover:border-white/10 transition flex items-center justify-between group cursor-pointer"
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center font-bold text-white/30 text-[9px] uppercase leading-tight group-hover:bg-primary/10 group-hover:text-primary transition">
                                                {new Date(expense.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                            </div>
                                            <div className="text-left">
                                                <h4 className="font-bold text-sm">{expense.description}</h4>
                                                <p className="text-[10px] text-white/40">In <span className="text-white/60">{expense.groups?.name}</span> • By {expense.created_by === user?.id ? 'You' : expense.profiles?.full_name}</p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-bold">Rs {expense.amount.toFixed(2)}</p>
                                        </div>
                                    </div>
                                ))}
                                {allExpenses.length === 0 && (
                                    <div className="py-10 text-center border border-dashed border-white/5 rounded-2xl opacity-40">
                                        <Receipt className="w-8 h-8 mx-auto mb-2" />
                                        <p className="text-xs">No recent expenses</p>
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-xl font-bold italic">Top Groups</h3>
                                <button onClick={() => setActiveTab('groups')} className="text-primary text-xs font-bold flex items-center gap-1 hover:underline">
                                    View All <ChevronRight className="w-3 h-3" />
                                </button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-left">
                                {groups.slice(0, 3).map(group => (
                                    <div
                                        key={group.id}
                                        onClick={() => navigate(`/group/${group.id}`)}
                                        className="p-5 rounded-2xl bg-[#0F0F0F] border border-white/5 hover:border-primary/30 transition group cursor-pointer shadow-lg"
                                    >
                                        <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center mb-3 group-hover:bg-primary/20 group-hover:text-primary transition">
                                            <Users className="w-5 h-5" />
                                        </div>
                                        <h4 className="font-bold text-base mb-1">{group.name}</h4>
                                        <p className="text-[10px] text-white/30">Member since {new Date(group.created_at).toLocaleDateString()}</p>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}

                    {activeTab === 'groups' && (
                        <div className="animate-in fade-in slide-in-from-bottom-2 duration-400">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-left">
                                <div>
                                    <h2 className="text-3xl font-bold italic">Your Groups</h2>
                                    <p className="text-white/40 text-sm">Manage all your sharing circles</p>
                                </div>
                                <button
                                    onClick={() => setShowCreateModal(true)}
                                    className="bg-primary text-dark font-bold px-6 py-3 rounded-xl hover:bg-white transition flex items-center gap-2 shadow-lg shadow-primary/10 self-start md:self-center"
                                >
                                    <PlusCircle className="w-5 h-5" />
                                    Create New Group
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 text-left">
                                {groups.filter(g => g.name.toLowerCase().includes(searchQuery.toLowerCase())).length > 0 ? (
                                    groups
                                        .filter(g => g.name.toLowerCase().includes(searchQuery.toLowerCase()))
                                        .map(group => (
                                            <div
                                                key={group.id}
                                                className="p-6 rounded-3xl bg-[#0F0F0F] border border-white/5 hover:border-primary/30 transition group relative shadow-xl hover:shadow-primary/5 flex flex-col justify-between min-h-[180px]"
                                            >
                                                <div
                                                    onClick={() => navigate(`/group/${group.id}`)}
                                                    className="cursor-pointer"
                                                >
                                                    <div className="flex justify-between items-start mb-4">
                                                        <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center group-hover:bg-primary/20 group-hover:text-primary transition">
                                                            <Users className="w-6 h-6" />
                                                        </div>
                                                        {group.role === 'admin' && (
                                                            <span className="text-[9px] bg-white/10 px-2 py-1 rounded text-white/50 font-bold uppercase tracking-tighter">Owner</span>
                                                        )}
                                                    </div>
                                                    <h4 className="font-bold text-lg mb-1 leading-tight">{group.name}</h4>
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <p className="text-[10px] text-white/30 uppercase tracking-widest font-bold">
                                                            {group.status === 'invited' ? 'Invitation Pending' : 'Active Member'}
                                                        </p>
                                                        <span className="text-white/10 text-[10px]">•</span>
                                                        <span className={`text-[10px] font-bold ${group.balance > 0 ? 'text-primary' : group.balance < 0 ? 'text-red-500' : 'text-white/30'}`}>
                                                            {group.balance > 0 ? `+ Rs ${group.balance.toFixed(2)}` : group.balance < 0 ? `- Rs ${Math.abs(group.balance).toFixed(2)}` : 'Settled'}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="mt-6 flex items-center gap-2 pt-4 border-t border-white/5">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            generateInviteLink(group.id);
                                                        }}
                                                        className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[10px] font-bold uppercase tracking-wider transition"
                                                    >
                                                        {copySuccess === group.id ? (
                                                            <><Check className="w-3.5 h-3.5 text-green-500" /> Copied</>
                                                        ) : (
                                                            <><Link className="w-3.5 h-3.5" /> Invite Link</>
                                                        )}
                                                    </button>
                                                </div>
                                            </div>
                                        ))
                                ) : (
                                    <div className="col-span-full py-20 flex flex-col items-center border-2 border-dashed border-white/5 rounded-[40px] opacity-50">
                                        <Users className="w-16 h-16 text-white/10 mb-6" />
                                        <p className="text-white/50 font-bold text-xl mb-6">You aren't in any groups yet</p>
                                        <button
                                            onClick={() => setShowCreateModal(true)}
                                            className="px-8 py-3 bg-white text-dark font-bold rounded-2xl hover:bg-primary transition shadow-xl"
                                        >
                                            Create your first group
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'expenses' && (
                        <div className="animate-in fade-in slide-in-from-bottom-2 duration-400 text-left">
                            <div className="mb-8">
                                <h2 className="text-3xl font-bold italic">All Expenses</h2>
                                <p className="text-white/40 text-sm">Full history across all your groups</p>
                            </div>

                            <div className="bg-[#0F0F0F] rounded-[40px] border border-white/5 overflow-hidden shadow-2xl">
                                <div className="p-6 border-b border-white/5 bg-white/[0.02] flex items-center justify-between">
                                    <span className="text-xs font-bold text-white/30 uppercase tracking-[0.2em] ml-2">Recent Transactions</span>
                                    <div className="flex gap-2">
                                        <div className="w-2.5 h-2.5 rounded-full bg-primary/20"></div>
                                        <div className="w-2.5 h-2.5 rounded-full bg-secondary/20"></div>
                                        <div className="w-2.5 h-2.5 rounded-full bg-white/10"></div>
                                    </div>
                                </div>

                                <div className="divide-y divide-white/5">
                                    {expensesLoading ? (
                                        <div className="p-20 flex justify-center">
                                            <Loader2 className="w-10 h-10 text-primary animate-spin" />
                                        </div>
                                    ) : allExpenses.filter(e => e.description.toLowerCase().includes(searchQuery.toLowerCase()) || e.groups?.name?.toLowerCase().includes(searchQuery.toLowerCase())).length > 0 ? (
                                        allExpenses
                                            .filter(e => e.description.toLowerCase().includes(searchQuery.toLowerCase()) || e.groups?.name?.toLowerCase().includes(searchQuery.toLowerCase()))
                                            .map(expense => (
                                                <div
                                                    key={expense.id}
                                                    onClick={() => navigate(`/group/${expense.group_id}`)}
                                                    className="p-6 hover:bg-white/[0.02] transition group cursor-pointer flex items-center justify-between"
                                                >
                                                    <div className="flex items-center gap-6">
                                                        <div className="w-14 h-14 bg-white/5 rounded-2xl flex flex-col items-center justify-center font-bold text-white/30 px-2 group-hover:bg-primary/10 group-hover:text-primary transition">
                                                            <span className="text-[10px] uppercase">{new Date(expense.created_at).toLocaleDateString(undefined, { month: 'short' })}</span>
                                                            <span className="text-lg text-white">{new Date(expense.created_at).getDate()}</span>
                                                        </div>
                                                        <div>
                                                            <h4 className="font-bold text-xl mb-1">{expense.description}</h4>
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-xs px-2 py-0.5 rounded-md bg-white/5 text-white/50 font-medium">
                                                                    {expense.groups?.name}
                                                                </span>
                                                                <span className="text-white/20">•</span>
                                                                <p className="text-xs text-white/40">
                                                                    Paid by <span className="text-white/60">{expense.created_by === user?.id ? 'You' : expense.profiles?.full_name}</span>
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-right flex items-center gap-6">
                                                        <div>
                                                            <p className="font-bold text-2xl tracking-tight">Rs {expense.amount.toFixed(2)}</p>
                                                            <p className={`text-[10px] font-bold uppercase tracking-widest ${expense.created_by === user?.id ? 'text-primary' : 'text-white/30'}`}>
                                                                {expense.created_by === user?.id ? 'You Paid' : 'Owed'}
                                                            </p>
                                                        </div>
                                                        <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                                                            <ChevronRight className="w-5 h-5" />
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                    ) : (
                                        <div className="py-20 flex flex-col items-center opacity-40">
                                            <Receipt className="w-16 h-16 mb-4" />
                                            <p className="font-bold text-xl">No expenses recorded yet</p>
                                            <p className="text-sm">Join a group to start splitting costs!</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {/* Create Group Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-[#0F0F0F] border border-white/10 rounded-2xl shadow-2xl overflow-hidden p-8 animate-in fade-in zoom-in duration-200">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-2xl font-bold">Create New Group</h3>
                            <button onClick={() => setShowCreateModal(false)} className="text-white/40 hover:text-white transition">
                                <X className="w-6 h-6" />
                            </button>
                        </div>
                        <p className="text-white/50 text-sm mb-6">Give your group a name to start splitting expenses.</p>

                        <form onSubmit={handleCreateGroup} className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-white/40 uppercase tracking-widest pl-1">Group Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Weekend Trip, Roommates"
                                    className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition"
                                    value={newGroupName}
                                    onChange={(e) => setNewGroupName(e.target.value)}
                                    required
                                    autoFocus
                                />
                            </div>

                            <div className="flex gap-3 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="flex-1 px-6 py-3 rounded-xl border border-white/10 hover:bg-white/5 transition font-bold"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={createLoading}
                                    className="flex-[2] px-8 py-3 bg-primary text-dark rounded-xl font-bold hover:bg-white transition disabled:opacity-50"
                                >
                                    {createLoading ? 'Creating...' : 'Create Group'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Invite via Email Modal */}
            {showInviteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="w-full max-w-sm bg-[#0F0F0F] border border-white/10 rounded-2xl shadow-2xl p-8 animate-in fade-in zoom-in duration-200">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold italic">Invite to {selectedGroup?.name}</h3>
                            <button onClick={() => setShowInviteModal(false)} className="text-white/40 hover:text-white transition">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSendInvite} className="space-y-4 text-left">
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-white/40 uppercase tracking-widest pl-1">Friend's Email</label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                                    <input
                                        type="email"
                                        placeholder="friend@email.com"
                                        className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition"
                                        value={inviteEmail}
                                        onChange={(e) => setInviteEmail(e.target.value)}
                                        required
                                        autoFocus
                                    />
                                </div>
                            </div>
                            <button
                                type="submit"
                                disabled={inviteLoading}
                                className="w-full py-4 bg-primary text-dark rounded-xl font-bold hover:bg-white transition disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {inviteLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "SEND INVITE"}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
