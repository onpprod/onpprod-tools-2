import React, { useEffect, useState, useRef } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { ApiError, apiFetch, WS_BASE_URL } from '../lib/api';
import { getPokerParticipantSecret, setPokerParticipantSecret } from '../lib/pokerIdentity';

const CARDS = ["?", "0", "1", "2", "3", "5", "8"];
const MAX_RECONNECT_ATTEMPTS = 3;

type ConnectionStatus = 'connected' | 'connecting' | 'reconnecting' | 'error';

interface Participant {
  nickname: string;
  is_you: boolean;
  is_online: boolean;
  is_observer: boolean;
  vote_state: 'waiting' | 'voted' | 'revealed' | 'offline' | 'observer';
  vote_display: string;
}

interface RoomState {
  round_number: number;
  revealed: boolean;
  is_observer: boolean;
  voted_count: number;
  eligible_voters: number;
  average_vote: number | null;
  my_vote: string;
  participants: Participant[];
}

type PlanningPokerClientMessage = {
  action: 'state' | 'heartbeat' | 'vote' | 'new_round' | 'reveal';
  state_version: number;
  vote?: string;
};

type PokerRoomEntryResponse = {
  room_code: string;
  nickname: string;
  is_observer: boolean;
  participant_secret: string;
};

declare global {
  interface Window {
    PLANNING_POKER?: {
      heartbeatIntervalMs?: number;
    };
  }
}

const PokerRoom: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  // Read room entry params.
  const query = new URLSearchParams(location.search);
  const nickname = query.get('nickname') || 'Anonymous';
  const role = query.get('role') || 'voter';
  const isObserver = role === 'observer';
  const [displayNickname, setDisplayNickname] = useState(nickname);
  const [displayIsObserver, setDisplayIsObserver] = useState(isObserver);

  // Connection state
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [connectionStatusText, setConnectionStatusText] = useState('Connecting');

  // Room state
  const [state, setState] = useState<RoomState>({
    round_number: 1,
    revealed: false,
    is_observer: isObserver,
    voted_count: 0,
    eligible_voters: isObserver ? 0 : 1,
    average_vote: null,
    my_vote: "",
    participants: []
  });

  // Pending action and UI state
  const [pendingVote, setPendingVote] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [copyBtnText, setCopyBtnText] = useState('Copy ID');

  const socketRef = useRef<WebSocket | null>(null);
  const stateVersionRef = useRef<number>(-1);
  const heartbeatTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef<number>(0);
  const intentionallyClosedRef = useRef<boolean>(false);

  const closeCurrentSocket = () => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
  };

  const returnToLobby = (message: string) => {
    intentionallyClosedRef.current = true;
    clearReconnectTimer();
    stopHeartbeat();
    closeCurrentSocket();
    navigate('/poker', {
      replace: true,
      state: {
        roomCode: code,
        nickname,
        role,
        message,
      },
    });
  };

  const isRoomEntryError = (err: unknown): err is ApiError => {
    return err instanceof ApiError && [400, 404, 409].includes(err.status);
  };

  // --- WebSocket connection and communication ---
  const connectSocket = () => {
    if (intentionallyClosedRef.current || !code) return;
    void connectSocketAsync();
  };

  const connectSocketAsync = async () => {
    if (intentionallyClosedRef.current || !code) return;

    setConnectionStatus(reconnectAttemptsRef.current > 0 ? 'reconnecting' : 'connecting');
    setConnectionStatusText('Checking identity');

    let entry: PokerRoomEntryResponse;
    try {
      const participantSecret = getPokerParticipantSecret(code, nickname);
      entry = await apiFetch<PokerRoomEntryResponse>(`/api/poker/rooms/${encodeURIComponent(code)}/join/`, {
        method: 'POST',
        json: {
          nickname,
          is_observer: isObserver,
          participant_secret: participantSecret,
        },
      });
      setPokerParticipantSecret(entry.room_code, entry.nickname, entry.participant_secret);
      setDisplayNickname(entry.nickname);
      setDisplayIsObserver(entry.is_observer);
    } catch (err) {
      if (isRoomEntryError(err)) {
        returnToLobby(err.message || 'Room not found or expired.');
        return;
      }
      setConnectionStatus('error');
      setConnectionStatusText(err instanceof ApiError ? err.message : 'Could not join room');
      return;
    }

    const search = new URLSearchParams({
      nickname: entry.nickname,
      role: entry.is_observer ? 'observer' : 'voter',
      participant_secret: entry.participant_secret,
    });
    const wsUrl = `${WS_BASE_URL}/ws/poker/room/${encodeURIComponent(code)}/?${search.toString()}`;

    setConnectionStatus(reconnectAttemptsRef.current > 0 ? 'reconnecting' : 'connecting');
    setConnectionStatusText('Connecting');

    try {
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.addEventListener('open', () => {
        setConnectionStatus('connected');
        setConnectionStatusText('Connected');
        reconnectAttemptsRef.current = 0;
        
        // Request the initial state from the server.
        sendJson({ action: "state", state_version: stateVersionRef.current });
        startHeartbeat();
      });

      socket.addEventListener('message', (event) => {
        handleSocketMessage(event.data);
      });

      socket.addEventListener('error', () => {
        setConnectionStatus('error');
        setConnectionStatusText('Connection failed');
      });

      socket.addEventListener('close', (event) => {
        stopHeartbeat();
        if (socketRef.current === socket) {
          socketRef.current = null;
        }
        
        if (!intentionallyClosedRef.current) {
          if (event.code === 1008) {
            returnToLobby(event.reason || 'Room not found or expired.');
            return;
          }

          if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
            scheduleReconnect();
          } else {
            setConnectionStatus('error');
            setConnectionStatusText('Backend unavailable');
          }
        }
      });
    } catch {
      setConnectionStatus('error');
      setConnectionStatusText('Connection failed');
    }
  };

  const handleSocketMessage = (rawData: string) => {
    let data;
    try {
      data = JSON.parse(rawData);
    } catch {
      return;
    }

    if (data.type === 'state') {
      const incomingVersion = Number(data.state_version ?? 0);
      if (incomingVersion < stateVersionRef.current) {
        return;
      }
      setState(data);
      stateVersionRef.current = incomingVersion;
      setPendingVote(null);
    } else if (data.type === 'pong') {
      const serverVersion = Number(data.state_version ?? -1);
      if (serverVersion > stateVersionRef.current) {
        sendJson({ action: "state", state_version: stateVersionRef.current });
      }
    } else if (data.type === 'error') {
      setPendingVote(null);
      setConnectionStatus('error');
      setConnectionStatusText(data.detail || 'Action rejected');
    }
  };

  const sendJson = (payload: PlanningPokerClientMessage): boolean => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(payload));
      return true;
    }
    return false;
  };

  const startHeartbeat = () => {
    stopHeartbeat();
    heartbeatTimerRef.current = window.setInterval(() => {
      const sent = sendJson({ action: "heartbeat", state_version: stateVersionRef.current });
      if (!sent) {
        stopHeartbeat();
        scheduleReconnect();
      }
    }, window.PLANNING_POKER?.heartbeatIntervalMs || 10000);
  };

  const stopHeartbeat = () => {
    if (heartbeatTimerRef.current) {
      window.clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
  };

  const scheduleReconnect = () => {
    if (reconnectTimerRef.current) return;
    
    reconnectAttemptsRef.current++;
    const delay = Math.min(8000, 800 * Math.pow(2, reconnectAttemptsRef.current - 1));
    setConnectionStatus('reconnecting');
    setConnectionStatusText(`Reconnecting in ${Math.ceil(delay / 1000)}s...`);
    
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      connectSocket();
    }, delay);
  };

  const clearReconnectTimer = () => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  // --- Button actions ---
  const submitVote = (value: string) => {
    if (state.revealed || pendingVote !== null || connectionStatus !== 'connected') return;
    
    setPendingVote(value);

    const sent = sendJson({ action: "vote", vote: value, state_version: stateVersionRef.current });
    if (!sent) {
      setPendingVote(null);
      setConnectionStatus('error');
      setConnectionStatusText('Not connected');
    }
  };

  const triggerRoundAction = () => {
    if (connectionStatus !== 'connected') return;

    const action = state.revealed ? "new_round" : "reveal";
    const sent = sendJson({ action, state_version: stateVersionRef.current });
    if (!sent) {
      setConnectionStatus('error');
      setConnectionStatusText('Not connected');
    }
  };

  const handleCopyRoomId = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopyState('copied');
      setCopyBtnText('Copied');
      setTimeout(() => {
        setCopyBtnText('Copy ID');
        setCopyState('idle');
      }, 1200);
    } catch {
      setCopyState('error');
      setCopyBtnText('Copy failed');
      setTimeout(() => {
        setCopyBtnText('Copy ID');
        setCopyState('idle');
      }, 1500);
    }
  };

  useEffect(() => {
    // Keep the initial state changes out of the synchronous effect body.
    const connectTimer = window.setTimeout(() => {
      connectSocket();
    }, 0);

    return () => {
      window.clearTimeout(connectTimer);
      intentionallyClosedRef.current = true;
      clearReconnectTimer();
      stopHeartbeat();
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
    // The socket lifecycle is intentionally tied to the room code only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  // --- UI helpers ---
  const canVote = connectionStatus === 'connected' && !state.revealed && !state.is_observer && pendingVote === null;
  const canTriggerRoundAction = connectionStatus === 'connected' && (state.revealed || state.voted_count > 0);
  
  const roundActionBtnText = state.revealed ? "Start new voting" : "Reveal votes";
  const voteProgressText = `${state.voted_count}/${state.eligible_voters} online voters voted`;
  
  const voteAverageText = state.average_vote !== null 
    ? `Average: ${Number(state.average_vote).toFixed(1).replace(/\.0$/, '')}`
    : "Average: -";

  return (
    <section className="poker-wrap poker-room-page">
      <div className="poker-room-shell">
        
        {/* Room header */}
        <div className="poker-room-header">
          <div className="flex flex-col">
            <div className="flex items-center gap-2 mb-1">
              <button 
                onClick={() => navigate('/poker')}
                className="text-text-muted hover:text-white transition-colors"
                title="Back to lobby"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-3xl font-bold text-white">Planning Poker</h1>
            </div>
            <p className="poker-meta text-sm text-text-muted">
              Connected as <strong className="text-white">{displayNickname}</strong>
              {displayIsObserver && <span className="text-primary font-semibold"> (Observer)</span>}
            </p>
          </div>
          <div className="poker-room-meta">
            <span 
              className="poker-connection-status border border-glass-border px-2.5 py-1.5 rounded-full bg-surface/18 text-xs font-semibold select-none flex items-center gap-1.5"
              data-status={connectionStatus}
              style={{
                borderColor: 
                  connectionStatus === 'connected' ? 'rgba(39, 201, 63, 0.45)' :
                  connectionStatus === 'connecting' || connectionStatus === 'reconnecting' ? 'rgba(255, 189, 46, 0.5)' :
                  'rgba(255, 95, 86, 0.55)',
                color: 
                  connectionStatus === 'connected' ? '#9ce6a7' :
                  connectionStatus === 'connecting' || connectionStatus === 'reconnecting' ? '#ffd77a' :
                  '#ffaaa5'
              }}
            >
              {connectionStatus === 'error' && <AlertCircle className="w-3.5 h-3.5" />}
              {connectionStatusText}
            </span>
            <span className="poker-room-pill">
              Room: <strong className="text-white font-semibold" id="room-code">{code}</strong>
            </span>
            <button 
              onClick={handleCopyRoomId}
              className={`poker-copy-btn ${copyState === 'copied' ? 'is-copied' : ''} ${copyState === 'error' ? 'is-error' : ''}`}
              type="button"
            >
              {copyBtnText}
            </button>
          </div>
        </div>

        {/* Round panel */}
        <div className="poker-round-panel">
          <div className="poker-round-metrics">
            <div className="poker-round-badge">
              Round <strong className="font-semibold text-white">{state.round_number}</strong>
            </div>
            <div className="poker-round-badge">
              {voteProgressText}
            </div>
            <div className="poker-round-badge">
              {voteAverageText}
            </div>
          </div>
          <button 
            className="btn-main"
            type="button" 
            disabled={!canTriggerRoundAction} 
            onClick={triggerRoundAction}
          >
            {roundActionBtnText}
          </button>
        </div>

        {/* Participants grid */}
        <div className="poker-participants">
          {state.participants.map((participant) => {
            const isYou = participant.is_you;
            
            // Resolve the participant vote badge style.
            let voteStatusClass = '';
            if (participant.vote_state === 'voted') {
              voteStatusClass = 'is-voted';
            } else if (participant.vote_state === 'revealed') {
              voteStatusClass = 'is-revealed';
            } else if (participant.vote_state === 'observer') {
              voteStatusClass = 'is-observer';
            } else if (participant.vote_state === 'offline') {
              voteStatusClass = 'is-offline';
            }

            return (
              <article 
                key={participant.nickname}
                className={`poker-member ${isYou ? 'poker-member-you' : ''} ${!participant.is_online ? 'poker-member-offline' : ''}`}
              >
                <span className="poker-member-name block font-semibold text-sm mb-1 text-white truncate">
                  {participant.nickname} {isYou && <span className="text-primary text-[10px] uppercase font-bold">(You)</span>}
                </span>
                <span className="poker-member-details block text-text-muted text-[11px] mb-2">
                  {participant.is_observer ? 'Observer' : 'Voter'} - {participant.is_online ? 'Online' : 'Offline'}
                </span>
                <div className={`poker-member-vote ${voteStatusClass}`}>
                  {participant.vote_display || 'Waiting'}
                </div>
              </article>
            );
          })}
        </div>

        {/* Vote cards panel */}
        {!state.is_observer ? (
          <div className="poker-vote-panel">
            <h2 className="text-xl font-bold text-white mb-1">Your vote</h2>
            <div className="poker-cards">
              {CARDS.map((value) => {
                const isActive = state.my_vote === value;
                const isPending = pendingVote === value;
                
                return (
                  <button 
                    key={value}
                    type="button" 
                    className={`poker-card-btn ${isActive ? 'active' : ''} ${isPending ? 'pending' : ''}`}
                    disabled={!canVote}
                    onClick={() => submitVote(value)}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="poker-vote-panel">
            <p className="poker-observer">
              Observer mode enabled. You cannot vote.
            </p>
          </div>
        )}
        
      </div>
    </section>
  );
};

export default PokerRoom;
