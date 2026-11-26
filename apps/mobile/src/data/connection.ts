import NetInfo from '@react-native-community/netinfo';
import { Emitter } from './storage';

/** What the status line says (principle 9). Offline is a normal state, not an error. */
export type ConnectionState = 'online' | 'offline' | 'serverDown';

/**
 * Combines the phone's network state with whether the last API request got an answer.
 * `isInternetReachable` isn't used: a local dev API on Wi-Fi without internet still works.
 */
export class Connection extends Emitter {
  private deviceOnline = true;
  private serverReachable = true;
  private state: ConnectionState = 'online';

  getSnapshot = (): ConnectionState => this.state;

  /** Watches the network; calls `onReconnect` when it comes back. Returns the unsubscribe. */
  watch(onReconnect: () => void): () => void {
    return NetInfo.addEventListener((s) => {
      const was = this.deviceOnline;
      this.deviceOnline = s.isConnected !== false;
      // Assume the server is back until a request says otherwise.
      if (this.deviceOnline && !was) this.serverReachable = true;
      this.update();
      if (this.deviceOnline && !was) onReconnect();
    });
  }

  /** Fed by the API client after every request. */
  reportServer = (reachable: boolean): void => {
    this.serverReachable = reachable;
    this.update();
  };

  private update(): void {
    const next: ConnectionState = !this.deviceOnline ? 'offline' : this.serverReachable ? 'online' : 'serverDown';
    if (next === this.state) return;
    this.state = next;
    this.emit();
  }
}
