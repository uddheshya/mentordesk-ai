# MongoDB indexes

The API creates basic indexes for document dates, chunk ownership and mentor-request dates at startup. For MongoDB Atlas, also create the vector index from `mentordesk_chunks_vector.json` on the `chunks` collection. Set `MONGODB_VECTOR_INDEX` to the index name. The fallback retrieval path keeps the demo usable with local MongoDB.
