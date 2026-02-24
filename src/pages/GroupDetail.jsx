import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabaseClient';
import { calculateBalances } from '../services/expenseService';
import {
    ArrowLeft,
    Users,
    Plus,
    UserPlus,
    Receipt,
    ChevronRight,
    Loader2,
    Mail,
    X,
    CreditCard,
    Calendar,
    Wallet,
    Percent,
    Variable,
    Check,
    Bell
} from 'lucide-react';

const GroupDetail = () => {
    const { groupId } = useParams();
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [group, setGroup] = useState(null);
    const [members, setMembers] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [balances, setBalances] = useState({ totalOwed: 0, totalOwes: 0, balance: 0, individualBalances: {} });
    const [loading, setLoading] = useState(true);
    const [expandedExpenseId, setExpandedExpenseId] = useState(null);

    // Modals
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [showExpenseModal, setShowExpenseModal] = useState(false);
    const [showSettleModal, setShowSettleModal] = useState(false);

    // Form states
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteLoading, setInviteLoading] = useState(false);

    const [expenseDesc, setExpenseDesc] = useState('');
    const [expenseAmount, setExpenseAmount] = useState('');
    const [expenseLoading, setExpenseLoading] = useState(false);
    const modalJustOpened = React.useRef(false);

    const [settleAmount, setSettleAmount] = useState('');
    const [settleWith, setSettleWith] = useState('');
    const [settleLoading, setSettleLoading] = useState(false);

    // Advanced features
    const [expensePaidBy, setExpensePaidBy] = useState('');
    const [expenseToEdit, setExpenseToEdit] = useState(null);
    const [approvalRequests, setApprovalRequests] = useState([]);
    const [approvingRequestId, setApprovingRequestId] = useState(null);
    const [membershipStatus, setMembershipStatus] = useState('joined');
    const [splitMode, setSplitMode] = useState('equal');
    const [memberAmounts, setMemberAmounts] = useState({});
    const [selectedMembers, setSelectedMembers] = useState([]);

    const fetchGroupData = async () => {
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        if (!currentUser) return;
        setUser(currentUser);

        const { data: groupData, error: groupError } = await supabase
            .from('groups')
            .select('*')
            .eq('id', groupId)
            .single();

        if (groupError) {
            navigate('/dashboard');
            return;
        }
        setGroup(groupData);

        const { data: memberData } = await supabase
            .from('group_members')
            .select('status, role, profile_id, profiles(full_name, email, avatar_url)')
            .eq('group_id', groupId);

        const currentMember = memberData?.find(m => m.profile_id === currentUser.id);
        setMembershipStatus(currentMember?.status || 'invited');
        setMembers(memberData || []);

        const { data: editRequests } = await supabase
            .from('expense_edits')
            .select('*, profiles:proposed_by(full_name), expenses!inner(created_by, description)')
            .eq('expenses.created_by', currentUser.id)
            .eq('status', 'pending');
        setApprovalRequests(editRequests || []);

        const { data: expenseData } = await supabase
            .from('expenses')
            .select('*, creator:profiles!created_by(full_name, avatar_url), payer:profiles!paid_by(full_name, avatar_url)')
            .eq('group_id', groupId)
            .order('created_at', { ascending: false });

        const expenseIds = expenseData?.map(e => e.id) || [];
        let splitsWithProfiles = [];
        if (expenseIds.length > 0) {
            const { data: splitData } = await supabase
                .from('expense_splits')
                .select('*, profiles!profile_id(full_name, avatar_url)')
                .in('expense_id', expenseIds);
            splitsWithProfiles = splitData || [];
        }

        const expensesWithSplits = expenseData?.map(e => ({
            ...e,
            splits: splitsWithProfiles.filter(s => s.expense_id === e.id)
        })) || [];

        setExpenses(expensesWithSplits);

        const b = await calculateBalances(groupId, currentUser.id);
        setBalances(b);
        setLoading(false);
    };

    const handleAcceptInvite = async () => {
        try {
            const { error } = await supabase
                .from('group_members')
                .update({ status: 'joined' })
                .eq('group_id', groupId)
                .eq('profile_id', user.id);
            if (error) throw error;
            fetchGroupData();
        } catch (err) {
            alert(err.message);
        }
    };

    const handleReviewEdit = async (request, newStatus) => {
        setApprovingRequestId(request.id);
        try {
            if (newStatus === 'approved') {
                const { error: expError } = await supabase
                    .from('expenses')
                    .update({
                        description: request.description,
                        amount: request.amount,
                        paid_by: request.paid_by
                    })
                    .eq('id', request.expense_id);
                if (expError) throw expError;

                await supabase.from('expense_splits').delete().eq('expense_id', request.expense_id);
                const { error: insError } = await supabase
                    .from('expense_splits')
                    .insert(request.splits.map(s => ({
                        expense_id: request.expense_id,
                        profile_id: s.profile_id,
                        amount_owed: s.amount_owed
                    })));
                if (insError) throw insError;
            }

            const { error: reqError } = await supabase
                .from('expense_edits')
                .update({ status: newStatus })
                .eq('id', request.id);
            if (reqError) throw reqError;

            fetchGroupData();
        } catch (err) {
            alert(err.message);
        } finally {
            setApprovingRequestId(null);
        }
    };

    useEffect(() => {
        fetchGroupData();
    }, [groupId]);

    useEffect(() => {
        if (showExpenseModal && modalJustOpened.current && members.length > 0) {
            const activeMembers = members.filter(m => m.status === 'joined' || m.status === 'invited');
            const joinedIds = activeMembers.map(m => m.profile_id);

            if (expenseToEdit) {
                setExpenseDesc(expenseToEdit.description);
                setExpenseAmount(expenseToEdit.amount.toString());
                setExpensePaidBy(expenseToEdit.paid_by || expenseToEdit.created_by);

                const splitMap = {};
                expenseToEdit.splits?.forEach(s => {
                    splitMap[s.profile_id] = s.amount_owed.toString();
                });
                setMemberAmounts(splitMap);
                setSelectedMembers(expenseToEdit.splits?.map(s => s.profile_id) || []);
                setSplitMode('unequal');
            } else {
                setExpenseDesc('');
                setExpenseAmount('');
                setExpensePaidBy(user?.id || '');
                setSelectedMembers(joinedIds);
                const initialAmounts = {};
                joinedIds.forEach(id => {
                    initialAmounts[id] = '';
                });
                setMemberAmounts(initialAmounts);
                setSplitMode('equal');
            }
            modalJustOpened.current = false;
        }
    }, [showExpenseModal, members, expenseToEdit, user]);

    const handleInvite = async (e) => {
        e.preventDefault();
        setInviteLoading(true);
        try {
            const { data: profileData, error: profileError } = await supabase
                .from('profiles')
                .select('id')
                .eq('email', inviteEmail)
                .single();

            if (profileError) throw new Error("User with this email not found.");

            const { error: inviteError } = await supabase
                .from('group_members')
                .insert([{
                    group_id: groupId,
                    profile_id: profileData.id,
                    status: 'invited',
                    role: 'member'
                }]);
            if (inviteError) throw inviteError;

            setShowInviteModal(false);
            setInviteEmail('');
            fetchGroupData();
        } catch (error) {
            alert(error.message);
        } finally {
            setInviteLoading(false);
        }
    };

    const handleExpenseSubmit = async (e) => {
        e.preventDefault();
        const amount = parseFloat(expenseAmount);
        if (!amount || isNaN(amount)) return;

        if (splitMode === 'unequal') {
            const total = Object.values(memberAmounts).reduce((sum, val) => sum + (parseFloat(val) || 0), 0);
            if (Math.abs(total - amount) > 0.01) {
                alert(`The total of individual amounts (Rs ${total.toFixed(2)}) must equal the expense amount (Rs ${amount.toFixed(2)})`);
                return;
            }
        } else if (splitMode === 'percentage') {
            const totalPercent = Object.values(memberAmounts).reduce((sum, val) => sum + (parseFloat(val) || 0), 0);
            if (Math.abs(totalPercent - 100) > 0.01) {
                alert("Percentages must add up to 100%");
                return;
            }
        }

        setExpenseLoading(true);
        try {
            let splits = [];
            if (splitMode === 'equal') {
                const splitAmount = amount / selectedMembers.length;
                splits = selectedMembers.map(profileId => ({
                    profile_id: profileId,
                    amount_owed: splitAmount
                }));
            } else {
                splits = Object.keys(memberAmounts)
                    .filter(profileId => parseFloat(memberAmounts[profileId]) > 0)
                    .map(profileId => {
                        let splitAmount = 0;
                        if (splitMode === 'unequal') {
                            splitAmount = parseFloat(memberAmounts[profileId]);
                        } else if (splitMode === 'percentage') {
                            splitAmount = (amount * parseFloat(memberAmounts[profileId])) / 100;
                        }
                        return { profile_id: profileId, amount_owed: splitAmount };
                    });
            }

            if (expenseToEdit) {
                if (expenseToEdit.created_by === user.id) {
                    await supabase.from('expenses').update({ description: expenseDesc, amount, paid_by: expensePaidBy }).eq('id', expenseToEdit.id);
                    await supabase.from('expense_splits').delete().eq('expense_id', expenseToEdit.id);
                    await supabase.from('expense_splits').insert(splits.map(s => ({ ...s, expense_id: expenseToEdit.id })));
                } else {
                    await supabase.from('expense_edits').insert([{
                        expense_id: expenseToEdit.id,
                        proposed_by: user.id,
                        description: expenseDesc,
                        amount,
                        paid_by: expensePaidBy,
                        splits
                    }]);
                    alert("Proposed changes sent for approval!");
                }
            } else {
                const { data: expenseData, error: expenseError } = await supabase
                    .from('expenses')
                    .insert([{
                        group_id: groupId,
                        description: expenseDesc,
                        amount,
                        created_by: user?.id,
                        paid_by: expensePaidBy
                    }])
                    .select()
                    .single();

                if (expenseError) throw expenseError;
                await supabase.from('expense_splits').insert(splits.map(s => ({ ...s, expense_id: expenseData.id })));
            }

            setExpenseDesc('');
            setExpenseAmount('');
            setMemberAmounts({});
            setSplitMode('equal');
            setExpenseToEdit(null);
            setShowExpenseModal(false);
            fetchGroupData();
        } catch (error) {
            alert(error.message);
        } finally {
            setExpenseLoading(false);
        }
    };

    const handleSettle = async (e) => {
        e.preventDefault();
        if (!settleAmount || !settleWith) return;

        setSettleLoading(true);
        try {
            const { error } = await supabase
                .from('settlements')
                .insert([{
                    group_id: groupId,
                    sender_id: user?.id,
                    receiver_id: settleWith,
                    amount: parseFloat(settleAmount)
                }]);

            if (error) throw error;
            setShowSettleModal(false);
            setSettleAmount('');
            setSettleWith('');
            fetchGroupData();
        } catch (error) {
            alert(error.message);
        } finally {
            setSettleLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0A0A0A] text-white font-sans">
            <header className="border-b border-white/5 bg-[#0F0F0F] px-4 md:px-8 py-4 flex items-center justify-between sticky top-0 z-10 backdrop-blur-md">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => navigate('/dashboard')}
                        className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="text-left">
                        <h1 className="text-xl font-bold truncate max-w-[150px] sm:max-w-none">{group?.name}</h1>
                        <p className="text-xs text-white/40">{members.length} members</p>
                    </div>
                </div>

                <div className="flex gap-2 sm:gap-3">
                    <button
                        onClick={() => setShowInviteModal(true)}
                        className="p-2 sm:px-4 sm:py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition flex items-center gap-2 text-sm font-bold"
                        title="Invite Friends"
                    >
                        <UserPlus className="w-4 h-4" />
                        <span className="hidden sm:inline">Invite Friends</span>
                    </button>
                    <button
                        onClick={() => {
                            modalJustOpened.current = true;
                            setShowExpenseModal(true);
                        }}
                        className="p-2 sm:px-4 sm:py-2 rounded-xl bg-primary text-dark hover:bg-white transition flex items-center gap-2 text-sm font-bold shadow-lg shadow-primary/20"
                        title="Add Expense"
                    >
                        <Plus className="w-4 h-4" />
                        <span className="hidden sm:inline">Add Expense</span>
                    </button>
                </div>
            </header>

            {membershipStatus === 'invited' ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 bg-[#0A0A0A] mt-20">
                    <div className="w-full max-w-md bg-[#0F0F0F] border border-white/10 rounded-3xl p-10 text-center shadow-2xl relative overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-700">
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-secondary to-primary"></div>
                        <div className="w-20 h-20 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-primary/20">
                            <Users className="w-10 h-10 text-primary" />
                        </div>
                        <h2 className="text-sm font-bold text-primary uppercase tracking-[0.2em] mb-2">Invitation</h2>
                        <h3 className="text-3xl font-bold mb-4 tracking-tight">Join {group.name}</h3>
                        <p className="text-white/50 mb-8 px-4 leading-relaxed">You've been invited to join this group. You must accept the invitation to view expenses and split bills.</p>

                        <div className="space-y-4">
                            <button
                                onClick={handleAcceptInvite}
                                className="w-full py-4 bg-primary text-dark font-black rounded-2xl hover:bg-white transition shadow-lg shadow-primary/20"
                            >
                                ACCEPT INVITATION
                            </button>
                            <button
                                onClick={() => navigate('/dashboard')}
                                className="w-full py-4 text-white/40 font-bold hover:text-white transition"
                            >
                                Not Now
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                <main className="max-w-[1400px] mx-auto p-4 md:p-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-6 text-left">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-center">
                                <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest mb-1">Net Balance</p>
                                <p className={`text-2xl font-bold ${balances.balance > 0 ? 'text-primary' : balances.balance < 0 ? 'text-red-400' : 'text-white/60'}`}>
                                    {balances.balance > 0 ? `+ Rs ${balances.balance.toFixed(2)}` : balances.balance < 0 ? `- Rs ${Math.abs(balances.balance).toFixed(2)}` : 'Rs 0.00'}
                                </p>
                                <p className="text-[10px] text-white/20 font-medium">
                                    {balances.balance === 0 ? 'You are settled up overall' : balances.balance > 0 ? 'Overall you are owed' : 'Overall you owe'}
                                </p>
                            </div>
                            <div className="p-4 rounded-2xl bg-green-500/5 border border-green-500/10">
                                <p className="text-[10px] font-bold text-green-500 uppercase tracking-widest mb-1">Owed to you</p>
                                <p className="text-2xl font-bold text-green-400">Rs {balances.totalOwed.toFixed(2)}</p>
                            </div>
                            <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/10">
                                <p className="text-[10px] font-bold text-red-500 uppercase tracking-widest mb-1">You owe</p>
                                <p className="text-2xl font-bold text-red-400">Rs {balances.totalOwes.toFixed(2)}</p>
                            </div>
                        </div>

                        <h2 className="text-lg font-bold flex items-center gap-2">
                            <Receipt className="w-5 h-5 text-primary" />
                            Group Activity
                        </h2>

                        <div className="space-y-4">
                            {expenses.length > 0 ? (
                                expenses.map(expense => (
                                    <div
                                        key={expense.id}
                                        className={`p-5 rounded-3xl bg-[#0F0F0F] border transition group cursor-pointer ${expandedExpenseId === expense.id ? 'border-primary/30 ring-1 ring-primary/20' : 'border-white/5 hover:border-white/10'}`}
                                        onClick={() => setExpandedExpenseId(expandedExpenseId === expense.id ? null : expense.id)}
                                    >
                                        <div className="flex items-center justify-between mb-4">
                                            <div className="flex items-center gap-4">
                                                <div className="w-12 h-12 bg-white/5 rounded-2xl flex flex-col items-center justify-center font-bold text-white/50 px-2 text-[9px] uppercase leading-tight group-hover:bg-primary/10 group-hover:text-primary transition">
                                                    <span>{new Date(expense.created_at).toLocaleDateString(undefined, { month: 'short' })}</span>
                                                    <span className="text-sm text-white">{new Date(expense.created_at).getDate()}</span>
                                                </div>
                                                <div>
                                                    <h4 className="font-bold text-lg">{expense.description}</h4>
                                                    <p className="text-xs text-white/40">
                                                        Paid by <span className="text-white/60">{expense.payer?.full_name || 'Someone'}</span>
                                                        {expense.paid_by === user?.id && <span className="ml-2 text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-md font-bold uppercase tracking-tighter">You Paid</span>}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setExpenseToEdit(expense);
                                                        modalJustOpened.current = true;
                                                        setShowExpenseModal(true);
                                                    }}
                                                    className="p-1.5 rounded-lg hover:bg-white/5 text-white/20 hover:text-primary transition"
                                                >
                                                    <Receipt className="w-4 h-4" />
                                                </button>
                                                <div className="text-right">
                                                    <p className="font-bold text-xl">Rs {expense.amount.toFixed(2)}</p>
                                                </div>
                                            </div>
                                        </div>

                                        {expandedExpenseId === expense.id && (
                                            <div className="mt-6 pt-6 border-t border-white/5">
                                                <h5 className="text-[10px] font-bold text-white/30 uppercase tracking-[0.2em] mb-4">Split Breakdown</h5>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                    {expense.splits?.map((split, sIdx) => (
                                                        <div key={sIdx} className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5">
                                                            <div className="flex items-center gap-3">
                                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center overflow-hidden border ${split.profile_id === expense.paid_by ? 'bg-primary/20 border-primary/30' : 'bg-white/5 border-white/10'}`}>
                                                                    {split.profiles?.avatar_url ? (
                                                                        <img src={split.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                                                                    ) : (
                                                                        <span className={`text-[10px] font-bold ${split.profile_id === expense.paid_by ? 'text-primary' : 'text-white/30'}`}>{split.profiles?.full_name?.charAt(0)}</span>
                                                                    )}
                                                                </div>
                                                                <div className="flex flex-col">
                                                                    <span className="text-xs font-medium text-white/70">
                                                                        {split.profiles?.full_name} {split.profile_id === user?.id && "(You)"}
                                                                    </span>
                                                                    {split.profile_id === expense.paid_by && (
                                                                        <span className="text-[8px] text-primary/60 font-bold uppercase tracking-tighter text-left">Payer</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <p className="text-xs font-bold">Rs {split.amount_owed.toFixed(2)}</p>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))
                            ) : (
                                <div className="py-12 flex flex-col items-center border-2 border-dashed border-white/5 rounded-3xl opacity-50">
                                    <Receipt className="w-10 h-10 mb-3" />
                                    <p className="text-sm">No activity yet.</p>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="space-y-6 text-left">
                        {approvalRequests.length > 0 && (
                            <div className="p-6 rounded-3xl bg-primary/5 border border-primary/20">
                                <h3 className="text-sm font-bold uppercase tracking-widest text-primary mb-4 flex items-center gap-2">
                                    <Bell className="w-4 h-4" />
                                    Review Edits ({approvalRequests.length})
                                </h3>
                                <div className="space-y-4">
                                    {approvalRequests.map(req => (
                                        <div key={req.id} className="p-4 rounded-2xl bg-black/40 border border-white/5 text-xs">
                                            <p className="text-white/60 mb-2">
                                                <span className="font-bold text-white">{req.profiles?.full_name}</span> proposed changes to
                                                <span className="font-bold text-white"> "{req.expenses?.description}"</span>
                                            </p>
                                            <div className="flex gap-2">
                                                <button onClick={() => handleReviewEdit(req, 'approved')} disabled={approvingRequestId === req.id} className="flex-1 bg-primary text-dark font-bold py-2 rounded-lg">Approve</button>
                                                <button onClick={() => handleReviewEdit(req, 'rejected')} disabled={approvingRequestId === req.id} className="flex-1 bg-white/5 text-white/40 py-2 rounded-lg">Reject</button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="p-6 rounded-3xl bg-white/5 border border-white/10">
                            <h3 className="text-sm font-bold uppercase tracking-widest text-white/40 mb-6 flex items-center gap-2">
                                <Users className="w-4 h-4" />
                                Members
                            </h3>
                            <div className="space-y-4">
                                {members.map((member, idx) => (
                                    <div key={idx} className="flex items-center justify-between group">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
                                                {member.profiles?.avatar_url ? <img src={member.profiles.avatar_url} alt="" className="w-full h-full object-cover" /> : <span className="text-xs font-bold text-primary">{member.profiles?.full_name?.charAt(0)}</span>}
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold">{member.profiles?.full_name}</p>
                                                <p className="text-[10px] text-white/30 capitalize">{member.status}</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {Object.keys(balances.individualBalances).length > 0 && (
                            <div className="p-6 rounded-3xl bg-white/5 border border-white/10">
                                <h3 className="text-sm font-bold uppercase tracking-widest text-white/40 mb-6 flex items-center gap-2">
                                    <Wallet className="w-4 h-4" />
                                    Debt Summary
                                </h3>
                                <div className="space-y-4">
                                    {Object.entries(balances.individualBalances).map(([profileId, amount]) => {
                                        if (Math.abs(amount) < 0.01) return null;
                                        const member = members.find(m => m.profile_id === profileId);
                                        return (
                                            <div key={profileId} className="flex items-center justify-between">
                                                <p className="text-xs font-medium text-white/70">{member?.profiles?.full_name}</p>
                                                <p className={`text-xs font-bold ${amount > 0 ? 'text-primary' : 'text-red-400'}`}>
                                                    {amount > 0 ? `owes you Rs ${amount.toFixed(2)}` : `you owe Rs ${Math.abs(amount).toFixed(2)}`}
                                                </p>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="p-6 rounded-3xl bg-secondary/10 border border-secondary/20 shadow-lg shadow-secondary/5">
                            <h3 className="text-sm font-bold text-secondary mb-2 flex items-center gap-2">
                                <Wallet className="w-4 h-4" />
                                Record Settlement
                            </h3>
                            <button onClick={() => setShowSettleModal(true)} className="w-full py-2 bg-secondary text-dark rounded-lg font-bold text-xs">Record Settlement</button>
                        </div>
                    </div>
                </main>
            )}

            {/* Modals */}
            {showInviteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="w-full max-w-sm bg-[#0F0F0F] border border-white/10 rounded-2xl shadow-2xl p-8">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold">Invite a Friend</h3>
                            <button onClick={() => setShowInviteModal(false)}><X className="w-5 h-5 text-white/40" /></button>
                        </div>
                        <form onSubmit={handleInvite} className="space-y-4">
                            <input type="email" placeholder="friend@email.com" className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 focus:ring-2 focus:ring-primary" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} required />
                            <button type="submit" disabled={inviteLoading} className="w-full py-3 bg-primary text-dark rounded-xl font-bold">{inviteLoading ? <Loader2 className="w-4 h-4 animate-spin text-center mx-auto" /> : "Send Invite"}</button>
                        </form>
                    </div>
                </div>
            )}

            {showExpenseModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-[#0F0F0F] border border-white/10 rounded-2xl shadow-2xl p-8">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold">{expenseToEdit ? "Edit Expense" : "Add Expense"}</h3>
                            <button onClick={() => setShowExpenseModal(false)}><X className="w-5 h-5 text-white/40" /></button>
                        </div>
                        <form onSubmit={handleExpenseSubmit} className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest pl-1">Description</label>
                                <input type="text" placeholder="e.g. Dinner" className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4" value={expenseDesc} onChange={(e) => setExpenseDesc(e.target.value)} required />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest pl-1">Amount (Rs)</label>
                                <input type="number" step="0.01" className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4" value={expenseAmount} onChange={(e) => setExpenseAmount(e.target.value)} required />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest pl-1">Who Paid?</label>
                                <select className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4" value={expensePaidBy} onChange={(e) => setExpensePaidBy(e.target.value)} required>
                                    {members.filter(m => m.status === 'joined' || m.status === 'invited').map(m => (
                                        <option key={m.profile_id} value={m.profile_id} className="bg-[#0F0F0F]">{m.profile_id === user?.id ? 'You' : m.profiles?.full_name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-4">
                                <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest pl-1">Split Method</label>
                                <div className="flex bg-white/5 p-1 rounded-xl gap-1">
                                    <button type="button" onClick={() => setSplitMode('equal')} className={`flex-1 py-2 text-xs font-bold rounded-lg ${splitMode === 'equal' ? 'bg-primary text-dark' : 'text-white/40'}`}>Equal</button>
                                    <button type="button" onClick={() => setSplitMode('unequal')} className={`flex-1 py-2 text-xs font-bold rounded-lg ${splitMode === 'unequal' ? 'bg-primary text-dark' : 'text-white/40'}`}>Unequal</button>
                                    <button type="button" onClick={() => setSplitMode('percentage')} className={`flex-1 py-2 text-xs font-bold rounded-lg ${splitMode === 'percentage' ? 'bg-primary text-dark' : 'text-white/40'}`}>Percent</button>
                                </div>
                            </div>
                            <div className="max-h-[200px] overflow-y-auto space-y-2">
                                {members.filter(m => m.status === 'joined' || m.status === 'invited').map(member => (
                                    <div key={member.profile_id} className="flex items-center justify-between p-2 rounded-lg bg-white/5">
                                        <span className="text-xs">{member.profiles?.full_name}</span>
                                        {splitMode === 'equal' ? (
                                            <input type="checkbox" checked={selectedMembers.includes(member.profile_id)} onChange={(e) => e.target.checked ? setSelectedMembers([...selectedMembers, member.profile_id]) : setSelectedMembers(selectedMembers.filter(id => id !== member.profile_id))} />
                                        ) : (
                                            <input type="number" step="any" className="w-20 bg-black/20 border border-white/10 rounded px-2 py-1 text-xs" value={memberAmounts[member.profile_id] || ''} onChange={(e) => setMemberAmounts({ ...memberAmounts, [member.profile_id]: e.target.value })} />
                                        )}
                                    </div>
                                ))}
                            </div>
                            <button type="submit" disabled={expenseLoading} className="w-full py-4 bg-primary text-dark rounded-xl font-bold mt-4">
                                {expenseLoading ? <Loader2 className="w-4 h-4 animate-spin text-center mx-auto" /> : (expenseToEdit ? (expenseToEdit.created_by === user?.id ? "Update Expense" : "Submit for Approval") : "Save Expense")}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {showSettleModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="w-full max-w-sm bg-[#0F0F0F] border border-white/10 rounded-2xl shadow-2xl p-8">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold">Record Payment</h3>
                            <button onClick={() => setShowSettleModal(false)}><X className="w-5 h-5 text-white/40" /></button>
                        </div>
                        <form onSubmit={handleSettle} className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest pl-1">Settle With</label>
                                <select className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4" value={settleWith} onChange={(e) => setSettleWith(e.target.value)} required>
                                    <option value="">Select member</option>
                                    {members.filter(m => m.profile_id !== user?.id).map(m => <option key={m.profile_id} value={m.profile_id} className="bg-[#0F0F0F]">{m.profiles?.full_name}</option>)}
                                </select>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest pl-1">Amount (Rs)</label>
                                <input type="number" step="0.01" className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4" value={settleAmount} onChange={(e) => setSettleAmount(e.target.value)} required />
                            </div>
                            <button type="submit" disabled={settleLoading} className="w-full py-3 bg-secondary text-dark rounded-xl font-bold mt-4">Confirm Settlement</button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GroupDetail;
