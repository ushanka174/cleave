export interface PlayerIdentity {
  id: string;
  username: string;
  isGuest: boolean;
}

export function getOrCreateGuestIdentity(): PlayerIdentity {
  try {
    const existingId = sessionStorage.getItem("cleave:guest-id");
    const existingName = sessionStorage.getItem("cleave:guest-name");
    if (existingId && existingName) {
      return { id: existingId, username: existingName, isGuest: true };
    }
    const num = Math.floor(1000 + Math.random() * 9000);
    const id = `guest-${crypto.randomUUID()}`;
    const username = `Guest-${num}`;
    sessionStorage.setItem("cleave:guest-id", id);
    sessionStorage.setItem("cleave:guest-name", username);
    return { id, username, isGuest: true };
  } catch {
    const num = Math.floor(1000 + Math.random() * 9000);
    return { id: `guest-${num}`, username: `Guest-${num}`, isGuest: true };
  }
}
