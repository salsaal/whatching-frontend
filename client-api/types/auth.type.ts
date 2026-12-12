export interface SignupPayload {
  name: string;
  email: string;
  phoneNumber: string;
  countryIso?: string;
  password: string;
  passwordConfirm: string;
}

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  phoneNumber: string;
  isVerified: boolean;
  createdAt?: string;
  updatedAt?: string;
  passwordChangedAt?: string;
  __v?: number;
}

export interface SignupResponse {
  status: string;
  message: string;
}

export interface VerifyResponse {
  status: string;
  message?: string;
  token: string;
  data: {
    user: {
      _id: string;
      name: string;
      email: string;
      phoneNumber: string;
      isVerified: boolean;
    };
  };
}

export interface LoginResponse {
  status: string;
  token: string;
  data: {
    user: {
      _id: string;
      name: string;
      email: string;
      phoneNumber: string;
      isVerified: boolean;
    };
  };
}

export interface ResetPasswordResponse {
  status: string;
  token: string;
  data: {
    user: {
      _id: string;
      name: string;
      email: string;
      phoneNumber: string;
      isVerified: boolean;
    };
  };
}

export interface MeResponse {
  status: string;
  data: {
    user: AuthUser;
  };
}

/** What the invite link shows before anyone signs in. */
export interface InvitePreview {
  workspaceName: string;
  inviterName: string | null;
  email: string;
  hasAccount: boolean;
  expiresAt: string;
}

export interface InvitePreviewResponse {
  status: string;
  data: { invite: InvitePreview };
}

export interface AcceptInviteNewPayload {
  name: string;
  phoneNumber: string;
  countryIso?: string;
  password: string;
  passwordConfirm: string;
}

/** Like login: the new person is signed in and joined. */
export interface AcceptInviteNewResponse {
  status: string;
  token: string;
  data: {
    user: AuthUser;
    orgId: string;
    workspaceName: string;
  };
}

export interface AcceptInviteResponse {
  status: string;
  message?: string;
  data: { orgId: string; workspaceName: string };
}
