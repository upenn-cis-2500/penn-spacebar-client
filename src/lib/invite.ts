const PENDING_INVITE = "sb.pendingInvite";

/** An invite code to accept once the user has signed in or registered. */
export const pendingInvite = {
  get: () => sessionStorage.getItem(PENDING_INVITE),
  set: (code: string) => sessionStorage.setItem(PENDING_INVITE, code),
  clear: () => sessionStorage.removeItem(PENDING_INVITE),
};
