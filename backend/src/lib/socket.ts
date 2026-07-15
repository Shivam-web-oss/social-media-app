import type { Server as SocketIOServer } from 'socket.io';
import type { SocketIOService } from '../services/socket.service.js';

export let io: SocketIOServer;
export let socketService: SocketIOService;

export function setSocketIO(socketIO: SocketIOServer, service: SocketIOService) {
  io = socketIO;
  socketService = service;
}
