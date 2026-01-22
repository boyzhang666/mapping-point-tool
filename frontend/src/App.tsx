import { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { GeneratePage } from './components/GeneratePage';
import { MappingsPage } from './components/MappingsPage';
import { TemplatesPage } from './components/TemplatesPage';
import { PropagationRulesPage } from './components/PropagationRulesPage';

function App() {
  const [page, setPage] = useState('generate');

  return (
    <div className="flex min-h-screen bg-gray-100">
      <Sidebar active={page} onChange={setPage} />
      <main className="flex-1 overflow-auto">
        {page === 'propagations' && <PropagationRulesPage />}
        {page === 'generate' && <GeneratePage />}
        {page === 'mappings' && <MappingsPage />}
        {page === 'templates' && <TemplatesPage />}
      </main>
    </div>
  );
}

export default App;
