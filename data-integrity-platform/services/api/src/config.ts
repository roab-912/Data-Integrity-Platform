export const config = {
  port: parseInt(process.env.PORT || "3000", 10),
  databaseUrl: process.env.DATABASE_URL || "postgresql://integrity:integrity@localhost:5432/integrity",
  nodeEnv: process.env.NODE_ENV || "development",
  anchoringUrl: process.env.ANCHORING_URL || "http://localhost:3001",
};
