import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import "dotenv/config";
import { PrismaClient } from "../../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
const rdsCaCertPath = process.env.RDS_CA_CERT_PATH;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing.");
}

let prismaConnectionString = connectionString;

if (rdsCaCertPath) {
  const databaseUrl = new URL(connectionString);

  // node-postgres replaces the explicit ssl object when these appear
  // in the connection string, so remove them before supplying our RDS CA.
  databaseUrl.searchParams.delete("sslmode");
  databaseUrl.searchParams.delete("sslcert");
  databaseUrl.searchParams.delete("sslkey");
  databaseUrl.searchParams.delete("sslrootcert");

  prismaConnectionString = databaseUrl.toString();
}

const adapter = new PrismaPg({
  connectionString: prismaConnectionString,
  ...(rdsCaCertPath
    ? {
        ssl: {
          ca: readFileSync(rdsCaCertPath, "utf8"),
          rejectUnauthorized: true,
        },
      }
    : {}),
});

const prisma = new PrismaClient({ adapter });

export default prisma;
