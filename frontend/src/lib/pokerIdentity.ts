const STORAGE_PREFIX = 'onpprod.poker.participant.v1';

const normalizeRoomCode = (roomCode: string): string => roomCode.trim().toUpperCase();

const normalizeNickname = (nickname: string): string => nickname.trim().toLocaleLowerCase();

const storageKey = (roomCode: string, nickname: string): string => {
  return `${STORAGE_PREFIX}:${normalizeRoomCode(roomCode)}:${normalizeNickname(nickname)}`;
};

export const getPokerParticipantSecret = (roomCode: string, nickname: string): string | null => {
  try {
    return localStorage.getItem(storageKey(roomCode, nickname));
  } catch {
    return null;
  }
};

export const setPokerParticipantSecret = (
  roomCode: string,
  nickname: string,
  participantSecret: string,
): void => {
  try {
    localStorage.setItem(storageKey(roomCode, nickname), participantSecret);
  } catch {
    // Storage can fail in private browsing or restricted contexts; the backend
    // will still protect the nickname, but this browser may need to rejoin.
  }
};
