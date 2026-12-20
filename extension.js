(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('Twitch Bot must run unsandboxed');
  }

  const WS_URL = 'wss://eventsub.wss.twitch.tv/ws?keepalive_timeout_seconds=10';
  const SUB_URL = 'https://api.twitch.tv/helix/eventsub/subscriptions';
  const CHAT_URL = 'https://api.twitch.tv/helix/chat/messages';

  // Bump VERSION every time you push a new copy of this file to GitHub.
  const VERSION = '0.2';
  // Raw link to this same file on GitHub. Replace USER, REPO and the file name.
  const UPDATE_URL = 'https://raw.githubusercontent.com/WawaBoi69/TwitchTurbowarp/refs/heads/main/extension.js';

  class Twitchbot {
    constructor() {
      this.userOAuth = '';
      this.latestVersion = '';
      this.refresh = '';
      this.clientSecret = '';
      this.appToken = '';
      this.clientId = '';
      this.botUserId = '';

      this.ws = null;
      this.sessionId = '';
      this.channels = []; // every channel id currently subscribed on this socket
      this.subs = {}; // channel id -> Twitch subscription id (needed to unsubscribe)
      this.connectTime = 0; // seconds, most recent connection
      this.error = '';

      this._user = '';
      this.lastText = '';
      this._lastChannel = '';
      this.log = [];
    }

    getInfo() {
      return {
        id: 'twitchbot',
        name: 'Twitch API',
        color1: '#9146ff',
        blocks: [
          {
            opcode: 'setCredentials',
            blockType: Scratch.BlockType.COMMAND,
            text: 'set OAuth token [OAUTH] refresh token [REFRESH] client id [CLIENT] client secret [SECRET] bot user id [USER]',
            arguments: {
              OAUTH: { type: Scratch.ArgumentType.STRING, defaultValue: 'OAUTH' },
              REFRESH: { type: Scratch.ArgumentType.STRING, defaultValue: 'REFRESH TOKEN' },
              CLIENT: { type: Scratch.ArgumentType.STRING, defaultValue: 'CLIENT ID' },
              SECRET: { type: Scratch.ArgumentType.STRING, defaultValue: 'CLIENT SECRET'},
              USER: { type: Scratch.ArgumentType.STRING, defaultValue: 'USER ID' }
            }
          },
            {
            opcode: 'refreshUserToken',
            blockType: Scratch.BlockType.COMMAND,
            text: 'refresh User OAuth token',
            },
                        {
            opcode: 'getUserOAuth',
            blockType: Scratch.BlockType.REPORTER,
            text: 'User OAuth Token'
          },
                                  {
            opcode: 'getRefresh',
            blockType: Scratch.BlockType.REPORTER,
            text: 'Refresh Token'
          },
          {
            opcode: 'refreshAppToken',
            blockType: Scratch.BlockType.COMMAND,
            text: 'refresh App OAuth token'
          },
          {
            opcode: 'getAppToken',
            blockType: Scratch.BlockType.REPORTER,
            text: 'App Access Token'
          },
          '---',
          {
            opcode: 'checkForUpdate',
            blockType: Scratch.BlockType.COMMAND,
            text: 'check for updates'
          },
          {
            opcode: 'updateAvailable',
            blockType: Scratch.BlockType.BOOLEAN,
            text: 'update available?'
          },
          {
            opcode: 'currentVersion',
            blockType: Scratch.BlockType.REPORTER,
            text: 'extension version'
          },
          {
            opcode: 'latestVersionReporter',
            blockType: Scratch.BlockType.REPORTER,
            text: 'latest version'
          },
          '---',
          {
            opcode: 'connectTo',
            blockType: Scratch.BlockType.COMMAND,
            text: 'connect to channel id [CHANNEL]',
            arguments: {
              CHANNEL: { type: Scratch.ArgumentType.STRING, defaultValue: 'broadcaster id' }
            }
          },
          {
            opcode: 'disconnect',
            blockType: Scratch.BlockType.COMMAND,
            text: 'disconnect from all channels'
          },
          {
            opcode: 'disconnectChannel',
            blockType: Scratch.BlockType.COMMAND,
            text: 'disconnect from channel id [CHANNEL]',
            arguments: {
              CHANNEL: { type: Scratch.ArgumentType.STRING, defaultValue: 'broadcaster id' }
            }
          },
          {
            opcode: 'isConnected',
            blockType: Scratch.BlockType.BOOLEAN,
            text: 'is connected?'
          },
          {
            opcode: 'latestConnectionTime',
            blockType: Scratch.BlockType.REPORTER,
            text: 'latest connection time (seconds)'
          },
          {
            opcode: 'currentChannels',
            blockType: Scratch.BlockType.REPORTER,
            text: 'connected channel ids'
          },
          {
            opcode: 'channelCount',
            blockType: Scratch.BlockType.REPORTER,
            text: 'number of connected channels'
          },
          {
            opcode: 'isInChannel',
            blockType: Scratch.BlockType.BOOLEAN,
            text: 'connected to channel id [CHANNEL]?',
            arguments: {
              CHANNEL: { type: Scratch.ArgumentType.STRING, defaultValue: 'broadcaster id' }
            }
          },
          {
            opcode: 'sessionIdReporter',
            blockType: Scratch.BlockType.REPORTER,
            text: 'session id'
          },
          {
            opcode: 'lastError',
            blockType: Scratch.BlockType.REPORTER,
            text: 'last error'
          },
          '---',
          {
            opcode: 'whenMessage',
            blockType: Scratch.BlockType.HAT,
            text: 'when chat message received',
            isEdgeActivated: false
          },
          {
            opcode: 'lastUser',
            blockType: Scratch.BlockType.REPORTER,
            text: 'last chatter'
          },
          {
            opcode: 'lastMessage',
            blockType: Scratch.BlockType.REPORTER,
            text: 'last message'
          },
          {
            opcode: 'lastMessageChannel',
            blockType: Scratch.BlockType.REPORTER,
            text: 'last message channel id'
          },
          {
            opcode: 'ifMessage',
            blockType: Scratch.BlockType.CONDITIONAL,
            branchCount: 1,
            text: 'if [MESSAGE] [MODE] [TRIGGER]',
            arguments: {
              MESSAGE: { type: Scratch.ArgumentType.STRING, defaultValue: 'message' },
              MODE: { type: Scratch.ArgumentType.STRING, menu: 'matchMenu', defaultValue: 'starts with' },
              TRIGGER: { type: Scratch.ArgumentType.STRING, defaultValue: '!hello' }
            }
          },
          '---',
          {
            opcode: 'sendMessage',
            blockType: Scratch.BlockType.COMMAND,
            text: 'send message [TEXT] to channel id [CHANNEL]',
            arguments: {
              TEXT: { type: Scratch.ArgumentType.STRING, defaultValue: 'Hello chat!' },
              CHANNEL: { type: Scratch.ArgumentType.STRING, defaultValue: 'broadcaster id' }
            }
          },
          {
            opcode: 'logText',
            blockType: Scratch.BlockType.REPORTER,
            text: 'connection log'
          },
          {
            opcode: 'clearLog',
            blockType: Scratch.BlockType.COMMAND,
            text: 'clear connection log'
          }
        ],
        menus: {
          matchMenu: {
            acceptReporters: true,
            items: ['starts with', 'contains', 'ends with']
          }
        }
      };
    }

    _log(msg) {
      const t = new Date().toTimeString().slice(0, 8);
      this.log.push(`${t} ${msg}`);
      if (this.log.length > 100) this.log.shift();
    }

    // Opens the websocket and resolves with the session id once Twitch says welcome.
    _openSocket() {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(WS_URL);
        this.ws = ws;
        const timeout = setTimeout(() => {
          reject(new Error('Timed out waiting for welcome message'));
          ws.close();
        }, 10000);

        ws.onmessage = (event) => {
          let msg;
          try { msg = JSON.parse(event.data); } catch (e) { return; }
          const type = msg.metadata && msg.metadata.message_type;

          if (type === 'session_welcome') {
            clearTimeout(timeout);
            resolve(msg.payload.session.id);
          } else if (type === 'notification') {
            const ev = msg.payload && msg.payload.event;
            if (ev && ev.message) {
              this._user = ev.chatter_user_name || '';
              this.lastText = ev.message.text || '';
              this._lastChannel = ev.broadcaster_user_id || '';
              this._log('Message from ' + this._user + ': ' + this.lastText);
              Scratch.vm.runtime.startHats('twitchbot_whenMessage');
            }
          } else if (type === 'session_reconnect') {
            this._log('Twitch asked to reconnect (not handled yet), reconnect manually');
          } else if (type === 'revocation') {
            const sub = msg.payload && msg.payload.subscription;
            this._log('A subscription was revoked: ' + (sub ? sub.status : 'unknown'));
          }
        };
        ws.onerror = () => {
          clearTimeout(timeout);
          reject(new Error('WebSocket error'));
        };
        ws.onclose = () => {
          if (this.ws === ws) {
            this.sessionId = '';
            this.channels = [];
            this.subs = {};
            this._log('Websocket closed');
          }
        };
      });
    }

    async connectTo(args) {
      const channel = Scratch.Cast.toString(args.CHANNEL).trim();
      const start = performance.now();
      this.error = '';
      this._log('Connecting to ' + channel);

      try {
        if (this.channels.includes(channel)) {
          this._log('Already connected to ' + channel + ', skipping.');
          return;
        }
        if (!this.userOAuth || !this.clientId || !this.botUserId) {
          throw new Error('Set OAuth token, client id and bot user id first');
        }
        if (!(await Scratch.canFetch(SUB_URL))) {
          throw new Error('Permission to reach api.twitch.tv was denied');
        }

        // Only open a new socket if we aren't already connected
        if (!this.isConnected()) {
          this._log('Websocket is not connected, connecting.');
          this.sessionId = await this._openSocket();
        } else {
          this._log('Websocket is already connected, skipping.');
        }

        const res = await Scratch.fetch(SUB_URL, {
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ' + this.userOAuth,
            'Client-Id': this.clientId,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            type: 'channel.chat.message',
            version: '1',
            condition: { broadcaster_user_id: channel, user_id: this.botUserId },
            transport: { method: 'websocket', session_id: this.sessionId }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`Subscribe failed: HTTP ${res.status} ${data.message || ''}`);

        this.channels.push(channel);
        if (data.data && data.data[0]) this.subs[channel] = data.data[0].id;
        this.connectTime = (performance.now() - start) / 1000;
        this._log('Connected to ' + channel);
      } catch (e) {
        this.error = String(e.message || e);
        this._log('Error: ' + this.error);
      }
    }

    disconnect() {
      if (this.ws) this.ws.close();
      this.ws = null;
      this.sessionId = '';
      this.channels = [];
      this.subs = {};
    }

    async disconnectChannel(args) {
      const channel = Scratch.Cast.toString(args.CHANNEL).trim();
      this.error = '';
      try {
        if (!this.channels.includes(channel)) {
          this._log('Not connected to ' + channel);
          return;
        }
        const id = this.subs[channel];
        if (id) {
          const url = SUB_URL + '?id=' + encodeURIComponent(id);
          if (!(await Scratch.canFetch(url))) throw new Error('Permission to reach api.twitch.tv was denied');
          const res = await Scratch.fetch(url, {
            method: 'DELETE',
            headers: {
              'Authorization': 'Bearer ' + this.userOAuth,
              'Client-Id': this.clientId
            }
          });
          if (!res.ok && res.status !== 404) throw new Error('Unsubscribe failed: HTTP ' + res.status);
        }
        this.channels = this.channels.filter(c => c !== channel);
        delete this.subs[channel];
        this._log('Disconnected from ' + channel);
      } catch (e) {
        this.error = String(e.message || e);
        this._log('Error: ' + this.error);
      }
    }

    clearLog() { this.log = []; }

    setCredentials(args) {
      this.userOAuth = Scratch.Cast.toString(args.OAUTH);
      this.refresh = Scratch.Cast.toString(args.REFRESH)
      this.clientId = Scratch.Cast.toString(args.CLIENT);
      this.clientSecret = Scratch.Cast.toString(args.SECRET)
      this.botUserId = Scratch.Cast.toString(args.USER);
    }
    
    getUserOAuth() { return this.userOAuth }
    getRefresh() { return this.refresh || '' }
    isConnected() { return !!this.ws && this.ws.readyState === WebSocket.OPEN; }
    latestConnectionTime() { return Math.round(this.connectTime * 1000) / 1000; }
    currentChannels() { return JSON.stringify(this.channels); }
    channelCount() { return this.channels.length; }
    isInChannel(args) { return this.channels.includes(Scratch.Cast.toString(args.CHANNEL).trim()); }
    sessionIdReporter() { return this.sessionId; }
    lastError() { return this.error; }
    whenMessage() { return true; } // startHats runs the hat's function; it must return true for the script to start
    lastUser() { return this._user; }
    lastMessage() { return this.lastText; }
    lastMessageChannel() { return this._lastChannel; }

    // Case-insensitive match; returning true runs the blocks inside the C
    ifMessage(args) {
      const msg = Scratch.Cast.toString(args.MESSAGE).toLowerCase();
      const trig = Scratch.Cast.toString(args.TRIGGER).toLowerCase();
      switch (Scratch.Cast.toString(args.MODE)) {
        case 'starts with': return msg.startsWith(trig);
        case 'ends with': return msg.endsWith(trig);
        default: return msg.includes(trig);
      }
    }

    async sendMessage(args) {
      this.error = '';
      try {
        if (!this.userOAuth || !this.clientId || !this.botUserId) {
          throw new Error('Set OAuth token, client id and bot user id first');
        }
        if (!(await Scratch.canFetch(CHAT_URL))) {
          throw new Error('Permission to reach api.twitch.tv was denied');
        }
        const res = await Scratch.fetch(CHAT_URL, {
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ' + this.userOAuth,
            'Client-Id': this.clientId,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            broadcaster_id: Scratch.Cast.toString(args.CHANNEL).trim(),
            sender_id: this.botUserId,
            message: Scratch.Cast.toString(args.TEXT)
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`Send failed: HTTP ${res.status} ${data.message || ''}`);
        const sent = data.data && data.data[0];
        if (sent && !sent.is_sent) {
          throw new Error('Message dropped: ' + ((sent.drop_reason && sent.drop_reason.message) || 'unknown'));
        }
      } catch (e) {
        this.error = String(e.message || e);
        this._log('Error: ' + this.error);
      }
    }
    async refreshUserToken() {
    this.error = '';
    try {
        if (!this.refresh || !this.clientId || !this.clientSecret) {
        throw new Error('Set refresh token, client id and client secret first');
        }
        const url = 'https://id.twitch.tv/oauth2/token';
        if (!(await Scratch.canFetch(url))) {
        throw new Error('Permission to reach id.twitch.tv was denied');
        }
        const res = await Scratch.fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: this.clientId,
            client_secret: this.clientSecret,
            grant_type: 'refresh_token',
            refresh_token: this.refresh
        }).toString()
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`Refresh failed: HTTP ${res.status} ${data.message || ''}`);

        this.userOAuth = data.access_token;
        if (data.refresh_token) this.refresh = data.refresh_token; // Twitch can issue a new one
        this._log('Token refreshed');
    } catch (e) {
        this.error = String(e.message || e);
        this._log('Error: ' + this.error);}
    }
    async refreshAppToken() {
      this.error = '';
      try {
        if (!this.clientId || !this.clientSecret) {
          throw new Error('Set client id and client secret first');
        }
        const url = 'https://id.twitch.tv/oauth2/token?' + new URLSearchParams({
          client_id: this.clientId,
          client_secret: this.clientSecret,
          grant_type: 'client_credentials'
        }).toString();
        if (!(await Scratch.canFetch(url))) {
          throw new Error('Permission to reach id.twitch.tv was denied');
        }
        const res = await Scratch.fetch(url, { method: 'POST' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`App token request failed: HTTP ${res.status} ${data.message || ''}`);

        this.appToken = data.access_token; // kept separate so the user token isn't overwritten
        this._log('App token refreshed');
      } catch (e) {
        this.error = String(e.message || e);
        this._log('Error: ' + this.error);
      }
    }

    // Reads the VERSION line out of the copy on GitHub. Reload the project to apply an update.
    async checkForUpdate() {
      this.error = '';
      try {
        const url = UPDATE_URL + '?t=' + Date.now(); // dodge the browser cache
        if (!(await Scratch.canFetch(url))) throw new Error('Permission to reach GitHub was denied');
        const res = await Scratch.fetch(url);
        if (!res.ok) throw new Error('Update check failed: HTTP ' + res.status);
        const text = await res.text();
        const m = text.match(/const VERSION = '([^']+)'/);
        if (!m) throw new Error('Could not find a version in the update file');
        this.latestVersion = m[1];
        this._log('Latest version: ' + this.latestVersion);
      } catch (e) {
        this.error = String(e.message || e);
        this._log('Error: ' + this.error);
      }
    }

    updateAvailable() { return !!this.latestVersion && this.latestVersion !== VERSION; }
    currentVersion() { return VERSION; }
    latestVersionReporter() { return this.latestVersion; }

    getAppToken() { return this.appToken || ''; }

    logText() { return this.log.join('\n'); }
  }

  Scratch.extensions.register(new Twitchbot());
})(Scratch);