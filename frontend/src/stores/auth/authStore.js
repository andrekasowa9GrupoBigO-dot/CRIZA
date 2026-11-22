import { Store } from '../Store.js';

class AuthStore extends Store {
  constructor() {
    super({
      isAuthenticated: false,
      user: null,
      isLoading: false,
      error: null,
    });
  }
}

export const authStore = new AuthStore();
