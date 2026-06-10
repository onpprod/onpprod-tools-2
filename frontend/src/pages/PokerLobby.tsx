import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { ApiError, apiFetch } from '../lib/api';
import { getPokerParticipantSecret, setPokerParticipantSecret } from '../lib/pokerIdentity';

type PokerRoomEntryResponse = {
  room_code: string;
  nickname: string;
  is_observer: boolean;
  participant_secret: string;
};

type PokerLobbyLocationState = {
  roomCode?: string;
  nickname?: string;
  role?: string;
  message?: string;
};

const PokerLobby: React.FC = () => {
  const { user, isAuthenticated } = useAppStore();
  const location = useLocation();
  const navigate = useNavigate();
  const locationState = location.state as PokerLobbyLocationState | null;

  const [createNickname, setCreateNickname] = useState(user?.username || '');
  const [createRole, setCreateRole] = useState('voter');

  const [joinRoomCode, setJoinRoomCode] = useState(locationState?.roomCode || '');
  const [joinNickname, setJoinNickname] = useState(
    isAuthenticated ? user?.username || '' : locationState?.nickname || '',
  );
  const [joinRole, setJoinRole] = useState(locationState?.role || 'voter');

  const [error, setError] = useState(locationState?.message || '');
  const [loadingAction, setLoadingAction] = useState<'create' | 'join' | null>(null);

  useEffect(() => {
    if (!locationState) return;
    navigate('/poker', { replace: true });
  }, [locationState, navigate]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    const nickname = isAuthenticated ? user?.username : createNickname.trim();
    if (!nickname) {
      setError('Please provide a nickname.');
      return;
    }

    setLoadingAction('create');
    try {
      const data = await apiFetch<PokerRoomEntryResponse>('/api/poker/rooms/', {
        method: 'POST',
        json: {
          nickname,
          is_observer: createRole === 'observer',
        },
      });
      setPokerParticipantSecret(data.room_code, data.nickname, data.participant_secret);
      const role = data.is_observer ? 'observer' : 'voter';
      navigate(`/poker/room/${data.room_code}?nickname=${encodeURIComponent(data.nickname)}&role=${role}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the room.');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const code = joinRoomCode.trim().toUpperCase();
    const nickname = isAuthenticated ? user?.username : joinNickname.trim();

    if (!code) {
      setError('Please provide a Room ID.');
      return;
    }
    if (!nickname) {
      setError('Please provide a nickname.');
      return;
    }

    setLoadingAction('join');
    try {
      const participantSecret = getPokerParticipantSecret(code, nickname);
      const data = await apiFetch<PokerRoomEntryResponse>(`/api/poker/rooms/${encodeURIComponent(code)}/join/`, {
        method: 'POST',
        json: {
          nickname,
          is_observer: joinRole === 'observer',
          participant_secret: participantSecret,
        },
      });
      setPokerParticipantSecret(data.room_code, data.nickname, data.participant_secret);
      const role = data.is_observer ? 'observer' : 'voter';
      navigate(`/poker/room/${data.room_code}?nickname=${encodeURIComponent(data.nickname)}&role=${role}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not join the room.');
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <section className="poker-wrap py-6 px-[8%] relative z-10">
      <div className="poker-card w-full max-w-[920px] mx-auto border border-glass-border rounded-xl bg-bg-deep/72 p-6 md:p-8 backdrop-blur-md shadow-2xl">
        <h1 className="text-3xl font-bold mb-2 text-white">Planning Poker</h1>
        <p className="poker-subtitle text-text-muted mb-6">
          Create or join an estimation room with secret votes and a reveal phase.
        </p>

        {error && <p className="poker-error text-red-400 text-sm mb-4 text-center">{error}</p>}

        <div className="poker-split grid md:grid-cols-2 gap-6 items-stretch">
          {/* Create Room Form */}
          <form onSubmit={handleCreateRoom} className="poker-panel poker-panel-primary border border-glass-border/30 rounded-xl p-5 bg-surface/12 flex flex-col gap-4">
            <h2 className="text-xl font-semibold text-white border-b border-glass-border/40 pb-2">Create Room</h2>
            {!isAuthenticated && (
              <div className="poker-field flex flex-col gap-1.5">
                <label className="text-sm text-text-muted font-medium" htmlFor="create-nickname">Nickname</label>
                <input
                  id="create-nickname"
                  type="text"
                  maxLength={60}
                  value={createNickname}
                  onChange={(e) => setCreateNickname(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-glass-border bg-surface/25 text-white focus:outline-none focus:border-primary"
                  required
                />
              </div>
            )}
            <div className="poker-field flex flex-col gap-1.5">
              <label className="text-sm text-text-muted font-medium" htmlFor="create-role">Role</label>
              <select
                id="create-role"
                value={createRole}
                onChange={(e) => setCreateRole(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-glass-border bg-surface/25 text-white focus:outline-none focus:border-primary cursor-pointer"
              >
                <option value="voter">Voter</option>
                <option value="observer">Observer</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={loadingAction !== null}
              className="btn-main mt-auto py-2.5 px-6 rounded-full bg-primary text-bg-deep font-semibold text-sm uppercase transition-all duration-400 border border-primary hover:bg-transparent hover:text-primary hover:shadow-[0_0_30px_rgba(167,235,242,0.35)]"
            >
              {loadingAction === 'create' ? 'Creating...' : 'Create Room'}
            </button>
          </form>

          {/* Join Room Form */}
          <form onSubmit={handleJoinRoom} className="poker-panel border border-glass-border/30 rounded-xl p-5 bg-surface/12 flex flex-col gap-4">
            <h2 className="text-xl font-semibold text-white border-b border-glass-border/40 pb-2">Join Room</h2>
            <div className="poker-field flex flex-col gap-1.5">
              <label className="text-sm text-text-muted font-medium" htmlFor="room-code">Room ID</label>
              <input
                id="room-code"
                type="text"
                maxLength={12}
                placeholder="e.g. AB12CD"
                value={joinRoomCode}
                onChange={(e) => setJoinRoomCode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-glass-border bg-surface/25 text-white focus:outline-none focus:border-primary uppercase"
                required
              />
            </div>
            {!isAuthenticated && (
              <div className="poker-field flex flex-col gap-1.5">
                <label className="text-sm text-text-muted font-medium" htmlFor="join-nickname">Nickname</label>
                <input
                  id="join-nickname"
                  type="text"
                  maxLength={60}
                  value={joinNickname}
                  onChange={(e) => setJoinNickname(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-glass-border bg-surface/25 text-white focus:outline-none focus:border-primary"
                  required
                />
              </div>
            )}
            <div className="poker-field flex flex-col gap-1.5">
              <label className="text-sm text-text-muted font-medium" htmlFor="join-role">Role</label>
              <select
                id="join-role"
                value={joinRole}
                onChange={(e) => setJoinRole(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-glass-border bg-surface/25 text-white focus:outline-none focus:border-primary cursor-pointer"
              >
                <option value="voter">Voter</option>
                <option value="observer">Observer</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={loadingAction !== null}
              className="btn-main mt-auto py-2.5 px-6 rounded-full border border-primary text-primary hover:bg-primary/10 font-semibold text-sm uppercase transition-all duration-400 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingAction === 'join' ? 'Joining...' : 'Join Room'}
            </button>
          </form>
        </div>

        {isAuthenticated && (
          <p className="poker-hint text-xs text-text-muted mt-6 text-center">
            You are joining as <strong className="text-white">{user?.username}</strong>.
          </p>
        )}
      </div>
    </section>
  );
};

export default PokerLobby;
