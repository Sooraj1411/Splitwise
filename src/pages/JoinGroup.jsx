import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabaseClient';
import { Loader2, Users, CheckCircle2, XCircle } from 'lucide-react';

const JoinGroup = () => {
    const { groupId } = useParams();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [group, setGroup] = useState(null);
    const [error, setError] = useState(null);
    const [joining, setJoining] = useState(false);
    const [user, setUser] = useState(null);

    useEffect(() => {
        const checkGroup = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            setUser(user);

            if (!user) {
                // Save target for redirect after login
                localStorage.setItem('redirectAfterLogin', `/join/${groupId}`);
                navigate('/login');
                return;
            }

            const { data, error } = await supabase
                .from('groups')
                .select('name, id')
                .eq('id', groupId)
                .single();

            if (error || !data) {
                setError("Group not found or the link is invalid.");
            } else {
                setGroup(data);

                // Check if already a member
                const { data: memberData } = await supabase
                    .from('group_members')
                    .select('id')
                    .eq('group_id', groupId)
                    .eq('profile_id', user.id)
                    .single();

                if (memberData) {
                    navigate(`/group/${groupId}`);
                }
            }
            setLoading(false);
        };

        checkGroup();
    }, [groupId, navigate]);

    const handleJoin = async () => {
        setJoining(true);
        try {
            const { error } = await supabase
                .from('group_members')
                .insert([{
                    group_id: groupId,
                    profile_id: user.id,
                    status: 'joined',
                    role: 'member'
                }]);

            if (error) throw error;
            navigate(`/group/${groupId}`);
        } catch (err) {
            setError(err.message);
        } finally {
            setJoining(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center text-white">
                <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
                <p className="text-white/50 animate-pulse">Checking group details...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center p-6 text-white font-sans">
            <div className="w-full max-w-md bg-[#0F0F0F] border border-white/10 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-secondary to-primary"></div>

                {error ? (
                    <div className="text-center py-4">
                        <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
                        <h2 className="text-2xl font-bold mb-2">Oops!</h2>
                        <p className="text-white/50 mb-8">{error}</p>
                        <button
                            onClick={() => navigate('/dashboard')}
                            className="w-full py-3 bg-white/5 border border-white/10 rounded-xl font-bold hover:bg-white/10 transition"
                        >
                            Back to Dashboard
                        </button>
                    </div>
                ) : (
                    <div className="text-center">
                        <div className="w-20 h-20 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-primary/20">
                            <Users className="w-10 h-10 text-primary" />
                        </div>
                        <h2 className="text-sm font-bold text-primary uppercase tracking-[0.2em] mb-2">Invitation</h2>
                        <h3 className="text-3xl font-bold mb-4 tracking-tight">Join {group.name}</h3>
                        <p className="text-white/50 mb-8 px-4">You've been invited to join this group to start splitting expenses.</p>

                        <div className="space-y-3">
                            <button
                                onClick={handleJoin}
                                disabled={joining}
                                className="w-full py-4 bg-primary text-dark font-black rounded-2xl hover:bg-white transition shadow-lg shadow-primary/20 flex items-center justify-center gap-2"
                            >
                                {joining ? <Loader2 className="w-5 h-5 animate-spin" /> : "JOIN GROUP"}
                            </button>
                            <button
                                onClick={() => navigate('/dashboard')}
                                className="w-full py-4 text-white/40 font-bold hover:text-white transition"
                            >
                                Decline Invitation
                            </button>
                        </div>

                        <div className="mt-8 pt-8 border-t border-white/5 flex items-center justify-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-green-500" />
                            <span className="text-[10px] text-white/30 font-bold uppercase tracking-widest">Secure & encrypted</span>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default JoinGroup;
