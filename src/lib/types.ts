// Minimal shapes of the Spacebar/Discord objects the client uses.
// TODO: generate these from the server's assets/openapi.json with openapi-typescript.

export interface User {
  id: string;
  username: string;
  discriminator?: string;
  global_name?: string | null;
  avatar?: string | null;
  bot?: boolean;
  // Profile fields (present on the signed-in user and in /users/:id/profile).
  banner?: string | null;
  accent_color?: number | null;
  bio?: string | null;
  pronouns?: string | null;
}

/** The signed-in user as GET /users/@me returns it. */
export interface PrivateUser extends User {
  email?: string | null;
  phone?: string | null;
  verified?: boolean;
  mfa_enabled?: boolean;
  premium_since?: string | null;
}

/** GET /users/:id/profile (only the parts the client shows). */
export interface UserProfile {
  user: User;
  user_profile?: { bio?: string | null; pronouns?: string | null; accent_color?: number | null; banner?: string | null };
  premium_since?: string | null;
}

export const ChannelType = {
  GuildText: 0,
  DM: 1,
  GuildVoice: 2,
  GroupDM: 3,
  GuildCategory: 4,
  GuildAnnouncement: 5,
} as const;

export interface Channel {
  id: string;
  type: number;
  guild_id?: string | null;
  name?: string | null;
  topic?: string | null;
  position?: number;
  parent_id?: string | null;
  recipients?: User[];
  last_message_id?: string | null;
  owner_id?: string | null;
}

export interface Role {
  id: string;
  name: string;
  color: number;
  position: number;
  hoist: boolean;
}

export interface Guild {
  id: string;
  name: string;
  icon?: string | null;
  owner_id?: string;
  channels: Channel[];
  roles: Role[];
  joined_at?: string;
}

export interface Member {
  user: User;
  nick?: string | null;
  roles: string[];
  joined_at?: string;
}

export interface Attachment {
  id: string;
  filename: string;
  url: string;
  proxy_url?: string;
  content_type?: string;
  width?: number | null;
  height?: number | null;
  size: number;
}

export interface Emoji {
  id?: string | null;
  name: string;
}

export interface Reaction {
  emoji: Emoji;
  count: number;
  me?: boolean;
}

export interface Message {
  id: string;
  channel_id: string;
  guild_id?: string;
  author: User;
  content: string;
  timestamp: string;
  edited_timestamp?: string | null;
  attachments: Attachment[];
  reactions?: Reaction[];
  mentions?: User[];
  mention_roles?: string[];
  mention_everyone?: boolean;
  message_reference?: { message_id?: string; channel_id?: string; guild_id?: string } | null;
  referenced_message?: Message | null;
  webhook_id?: string | null;
  type?: number;
  nonce?: string;
  /** Client-only: optimistic message waiting for the server. */
  pending?: boolean;
}
