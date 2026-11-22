import {
  uploadKnowledge,
  listKnowledgeDocuments,
  deleteKnowledgeDocument,
  searchKnowledge,
} from '../../services/api/knowledgeService.js';

export default function renderLibrary(rootElement) {
  rootElement.innerHTML = `
    <div class="page library-page">
      <header class="page-header"><div><p class="eyebrow">Pesquisa documental</p><h1>Biblioteca científica</h1></div></header>

      <article class="card knowledge-upload">
        <div><p class="eyebrow">INDEXAÇÃO RAG</p><h2>Adicionar documento médico</h2></div>
        <form class="knowledge-upload-form">
          <input name="title" aria-label="Título" placeholder="Título do documento" />
          <select name="category" aria-label="Categoria"><option>Anatomia</option><option>Fisiologia</option><option>Farmacologia</option><option>Clínica</option></select>
          <input name="file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" required />
          <button class="button button-accent" type="submit">Indexar documento</button>
        </form>
        <progress hidden value="0" max="100" data-upload-progress></progress>
        <p data-upload-status aria-live="polite"></p>
      </article>

      <form class="card library-search">
        <input type="search" name="query" aria-label="Pesquisar documentos" placeholder="Pesquisar artigos, protocolos ou termos médicos…" />
        <button class="button button-accent" type="submit">Pesquisa semântica</button>
      </form>

      <section class="library-layout">
        <div class="document-list" data-document-list></div>
        <aside class="card search-results" data-search-results><p>Os resultados científicos aparecerão aqui com citações.</p></aside>
      </section>
    </div>`;

  const uploadForm = rootElement.querySelector('.knowledge-upload-form');
  const uploadStatus = rootElement.querySelector('[data-upload-status]');
  const documentList = rootElement.querySelector('[data-document-list]');

  async function loadDocuments() {
    try {
      const data = await listKnowledgeDocuments();
      documentList.innerHTML = '';
      if (!data.documents?.length) {
        documentList.innerHTML = '<article class="card document-card"><p>Ainda não existem documentos indexados.</p></article>';
        return;
      }
      data.documents.forEach((document) => {
        const card = document.createElement('article');
        card.className = 'card document-card';
        card.innerHTML = `
          <span>${document.category}</span>
          <h2>${document.title}</h2>
          <p>${document.filename || ''} · ${document.chunk_count || 0} segmentos</p>
          <small>${document.created_at ? new Date(document.created_at).toLocaleString('pt-PT') : ''}</small>
          <button class="button" type="button" data-remove-document="${document.id}">Remover</button>`;
        documentList.append(card);
      });
      documentList.querySelectorAll('[data-remove-document]').forEach((button) => {
        button.addEventListener('click', async () => {
          try {
            await deleteKnowledgeDocument(button.dataset.removeDocument);
            await loadDocuments();
          } catch (error) {
            uploadStatus.textContent = error.message;
          }
        });
      });
    } catch (error) {
      documentList.innerHTML = `<article class="card document-card"><p>${error.message}</p></article>`;
    }
  }

  uploadForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(uploadForm);
    const file = data.get('file');
    if (!(file instanceof File) || file.size === 0) {
      uploadStatus.textContent = 'Selecione um documento válido.';
      return;
    }
    try {
      uploadStatus.textContent = 'A extrair texto e gerar segmentos…';
      const result = await uploadKnowledge(file, data.get('title')?.trim(), data.get('category'));
      uploadStatus.textContent = `Indexação concluída: ${result.document.chunk_count} segmentos.`;
      uploadForm.reset();
      await loadDocuments();
    } catch (error) {
      uploadStatus.textContent = error.message;
    }
  });

  rootElement.querySelector('.library-search').addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get('query')?.trim();
    if (!query) return;
    const resultsElement = rootElement.querySelector('[data-search-results]');
    resultsElement.innerHTML = '<p>A pesquisar a biblioteca…</p>';
    try {
      const data = await searchKnowledge(query, 4);
      resultsElement.innerHTML = data.results?.length
        ? data.results.map((result) => `<article class="knowledge-result"><div><span>${Math.round(result.score * 100)}%</span><small>${result.citation}</small></div><p>${result.text}</p></article>`).join('')
        : '<p>Nenhum trecho relevante encontrado.</p>';
    } catch (error) {
      resultsElement.innerHTML = `<p>${error.message}</p>`;
    }
  });

  loadDocuments();
}
