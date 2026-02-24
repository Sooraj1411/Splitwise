import { supabase } from './supabaseClient';

export const calculateBalances = async (groupId, userId) => {
    // 1. Get all expenses in group
    const { data: expenses } = await supabase
        .from('expenses')
        .select('id, amount, created_by')
        .eq('group_id', groupId);

    // 2. Get all splits for these expenses
    const { data: splits } = await supabase
        .from('expense_splits')
        .select('expense_id, profile_id, amount_owed')
        .in('expense_id', expenses?.map(e => e.id) || []);

    // 3. Get all settlements
    const { data: settlements } = await supabase
        .from('settlements')
        .select('*')
        .eq('group_id', groupId);

    let totalOwed = 0;
    let totalOwes = 0;
    const individualBalances = {}; // profile_id -> amount (positive = they owe user, negative = user owes them)

    // Calculate balances from expenses and splits
    splits?.forEach(split => {
        const expense = expenses.find(e => e.id === split.expense_id);
        if (!expense) return;

        const otherId = expense.created_by === userId ? split.profile_id : expense.created_by;

        // Skip if it's the user's own split in their own expense or someone else's expense
        if (split.profile_id === userId && expense.created_by === userId) return;
        if (split.profile_id !== userId && expense.created_by !== userId) return;

        if (!individualBalances[otherId]) individualBalances[otherId] = 0;

        if (expense.created_by === userId && split.profile_id !== userId) {
            // User paid, someone else owes
            totalOwed += split.amount_owed;
            individualBalances[otherId] += split.amount_owed;
        } else if (expense.created_by !== userId && split.profile_id === userId) {
            // Someone else paid, user owes
            totalOwes += split.amount_owed;
            individualBalances[otherId] -= split.amount_owed;
        }
    });

    // Adjust with settlements
    settlements?.forEach(s => {
        const otherId = s.sender_id === userId ? s.receiver_id : s.sender_id;
        if (!individualBalances[otherId]) individualBalances[otherId] = 0;

        if (s.sender_id === userId) {
            totalOwes -= s.amount;
            individualBalances[otherId] += s.amount; // Reducing debt to them
        } else if (s.receiver_id === userId) {
            totalOwed -= s.amount;
            individualBalances[otherId] -= s.amount; // Reducing their debt to user
        }
    });

    return {
        totalOwed: Math.max(0, totalOwed),
        totalOwes: Math.max(0, totalOwes),
        balance: totalOwed - totalOwes,
        individualBalances
    };
};
