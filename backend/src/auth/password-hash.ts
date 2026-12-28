// The bcrypt cost of every stored password. Raising it leaves the old hashes at the old cost, so the
// hash below must be made again with the new one.
export const PASSWORD_HASH_COST = 12;

// Compared with the password when the email is unknown: without that work the answer would come much
// sooner than for a wrong password and tell which emails have an account. It is the hash of a random
// password that nobody kept, and a match would not sign anyone in anyway.
export const UNKNOWN_USER_HASH = '$2b$12$F.H.u6uG9IuYveDhvUlFhe7EVNT5AeGtjRffhFXu2OPmJqabLI9Mm';
