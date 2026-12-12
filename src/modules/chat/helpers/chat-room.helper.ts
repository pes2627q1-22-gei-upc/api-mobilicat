/** The socket.io room of the chat of a line. */
export function roomOf(routeId: string): string {
  return `route:${routeId}`;
}
