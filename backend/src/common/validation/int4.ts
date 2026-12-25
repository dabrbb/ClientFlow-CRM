// The largest value of a PostgreSQL integer column, the type of every id. A larger one cannot be
// stored or looked up: the query itself fails, which would be a 500.
export const INT4_MAX = 2_147_483_647;
export const INT4_MIN = -2_147_483_648;
