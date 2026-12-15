import { MongoClient, type Collection, type Db, type Document as MongoDocument } from "mongodb";

export type DocumentRecord = {
  _id: string;
  name: string;
  text: string;
  status: "queued" | "processing" | "ready" | "failed";
  createdAt: Date;
  updatedAt: Date;
  error?: string;
};

export type ChunkRecord = {
  _id: string;
  documentId: string;
  documentName: string;
  text: string;
  embedding?: number[];
  createdAt: Date;
};

export type MentorRequestRecord = {
  _id: string;
  courseTopic: string;
  studentContext: string;
  preferredTime: string;
  status: "open";
  source: "assistant";
  createdAt: Date;
};

let client: MongoClient | undefined;
let database: Db | undefined;

export async function connectDb(uri: string): Promise<Db> {
  if (!database) {
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 5_000 });
    await client.connect();
    database = client.db();
    await Promise.all([
      database.collection<DocumentRecord>("documents").createIndex({ createdAt: -1 }),
      database.collection<ChunkRecord>("chunks").createIndex({ documentId: 1 }),
      database.collection<MentorRequestRecord>("mentor_requests").createIndex({ createdAt: -1 })
    ]);
  }
  return database;
}

export function collection<T extends MongoDocument>(name: string): Collection<T> {
  if (!database) throw new Error("Database is not connected");
  return database.collection<T>(name);
}

export async function closeDb(): Promise<void> {
  await client?.close();
  client = undefined;
  database = undefined;
}
