// lib/getRoomId.js
// Two users should always land in the SAME room regardless of who opens
// the chat first. Sorting the IDs alphabetically before joining guarantees
// getRoomId("alice","bob") === getRoomId("bob","alice").

export function getRoomId(userIdA, userIdB) {
  return [userIdA, userIdB].sort().join("__");
}
