import asyncio
from uuid import uuid4
import psycopg
from psycopg.rows import dict_row
from .config import settings
from .providers import get_provider

def chunks(text: str, size: int = 1200, overlap: int = 160) -> list[str]:
    clean = " ".join(text.split())
    if not clean:
        return []
    result, start = [], 0
    while start < len(clean):
        end = min(len(clean), start + size)
        if end < len(clean):
            boundary = clean.rfind(" ", start, end)
            if boundary > start + size // 2:
                end = boundary
        result.append(clean[start:end])
        if end >= len(clean):
            break
        start = max(start + 1, end - overlap)
    return result

async def index_document(org_id: str, document_id: str, text: str) -> int:
    pieces = chunks(text)
    provider = get_provider()
    vectors = await provider.embed(pieces, task_type="RETRIEVAL_DOCUMENT") if pieces else []
    with psycopg.connect(settings.database_url) as conn:
        with conn.cursor() as cur:
            cur.execute('DELETE FROM "KnowledgeChunk" WHERE "documentId"=%s AND "organizationId"=%s', (document_id, org_id))
            for n, (piece, vector) in enumerate(zip(pieces, vectors)):
                cur.execute('INSERT INTO "KnowledgeChunk" ("id","organizationId","documentId","ordinal","text","embedding") VALUES (%s,%s,%s,%s,%s,%s::vector)', (str(uuid4()), org_id, document_id, n, piece, str(vector)))
            cur.execute('UPDATE "KnowledgeDocument" SET "status"=%s WHERE "id"=%s AND "organizationId"=%s', ('READY', document_id, org_id))
    return len(pieces)

async def retrieve(org_id: str, question: str, limit: int = 3) -> list[dict]:
    provider = get_provider()
    vector = (await provider.embed([question], task_type="RETRIEVAL_QUERY"))[0]
    def query():
        with psycopg.connect(settings.database_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute('''SELECT c."id",c."text",d."fileName",c."documentId",(c."embedding" <=> %s::vector) AS distance
                  FROM "KnowledgeChunk" c JOIN "KnowledgeDocument" d ON d."id"=c."documentId"
                  WHERE c."organizationId"=%s AND d."organizationId"=%s AND d."status"='READY' AND c."embedding" IS NOT NULL
                  ORDER BY c."embedding" <=> %s::vector LIMIT %s''', (str(vector), org_id, org_id, str(vector), limit))
                return [row for row in cur.fetchall() if float(row["distance"]) <= settings.rag_max_distance]
    return await asyncio.to_thread(query)
