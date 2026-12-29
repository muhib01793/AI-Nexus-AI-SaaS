# AI and ML documentation

## Provider and RAG

`AI_PROVIDER=gemini` is the default, with `gemini-3.5-flash-lite` as primary and `gemini-3.8-flash` as fallback. The existing assistant endpoint streams SSE when requested. Transient errors retry up to three times per model before the first token; an in-progress stream is never restarted. General requests skip retrieval; company prompts and contextual follow-ups get tenant-filtered, relevance-limited RAG. Retrieval-free requests without history may be cached briefly in Redis under a key scoped to the organization. `AI_PROVIDER=mock` remains a transparent development retrieval preview. `AI_PROVIDER=openai` retains the OpenAI provider. `AI_PROVIDER=transformers` uses optional local MiniLM embeddings and the configured OpenAI generation fallback. Missing/unavailable providers yield sanitized errors. API keys are environment-injected and must be held in a deployment secret manager.

Documents are extension-checked, limited to 10 MB, parsed as PDF/TXT/DOCX, whitespace-cleaned and split into overlapping 1,200-character chunks. Embeddings are stored in pgvector and queried with cosine distance using organization predicates. Responses include document ID, filename, excerpt and similarity distance. Prompt content treats retrieved data as untrusted. OCR/scanned PDF, malware scanning, provider-specific data controls and retention automation remain unimplemented. Document deletion is tenant-checked and cascades to chunks.

## Machine learning

`/ml/benchmark` executes a reproducible stratified split and StandardScaler + LogisticRegression on scikit-learn's public Wisconsin diagnostic breast-cancer dataset. Returned metrics are real for that run, but unrelated to leads, churn or support. `ml.train_binary_baseline` provides train/test separation, scaling, logistic baseline, precision/recall/F1/ROC-AUC and joblib persistence for caller-supplied labeled binary data. No business training dataset exists, so there is no lead score, churn or support model endpoint and no business accuracy claim.

The optional `scripts/train_mlp_experiment.py` compares a small PyTorch MLP with LogisticRegression on explicitly synthetic data, records metrics and saves the state dictionary. It requires the optional `deep-learning` extra, CPU-capable PyTorch, and is a development experiment, not a deployable business model. GPU acceleration is optional; no GPU runtime was verified in this workspace.

## Versioning and reproducibility

The baseline trainer uses a fixed seed and saves a model artifact. A production model registry, data lineage, feature schema validation, drift monitoring, approval gates and rollback are still needed. Dataset consent, label quality and fairness review must precede business model training.
