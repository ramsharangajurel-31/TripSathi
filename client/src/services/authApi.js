import api from "./api";

// Thin wrappers over /api/auth and /api/users. Each returns the user (or
// nothing); errors are thrown for the caller to pass to toApiError().

export const fetchCurrentUser = async () => (await api.get("/auth/me")).data.data.user;

export const loginRequest = async (email, password) =>
  (await api.post("/auth/login", { email, password })).data.data.user;

export const registerRequest = async (details) =>
  (await api.post("/auth/register", details)).data.data.user;

export const logoutRequest = async () => {
  await api.post("/auth/logout");
};

export const updateProfileRequest = async (changes) =>
  (await api.patch("/users/profile", changes)).data.data.user;

export const changePasswordRequest = async (currentPassword, newPassword) =>
  (await api.patch("/users/password", { currentPassword, newPassword })).data.data.user;

export const forgotPasswordRequest = async (email) =>
  (await api.post("/auth/forgot-password", { email })).data.data;

export const resetPasswordRequest = async (token, password) =>
  (await api.post("/auth/reset-password", { token, password })).data.data;

export const verifyEmailRequest = async (token) =>
  (await api.post("/auth/verify-email", { token })).data.data;

export const resendVerificationRequest = async () =>
  (await api.post("/auth/resend-verification")).data.data;

// Own data: a JSON copy of everything stored for this account, and deletion.
export const exportMyDataRequest = async () => (await api.get("/users/me/export")).data.data;

export const deleteMyAccountRequest = async (password) =>
  (await api.delete("/users/me", { data: { password } })).data.data;
