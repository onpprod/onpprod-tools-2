import React, { useEffect, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import type { Card } from '../store/useAppStore';
import { Plus, Trash2, Edit, RefreshCw } from 'lucide-react';

const Kanban: React.FC = () => {
  const {
    kanbanColumns,
    loadKanban,
    saveKanban,
    addColumn,
    renameColumn,
    removeColumn,
    addCard,
    updateCard,
    removeCard,
    resetKanban
  } = useAppStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<{ columnId: string; card: Card } | null>(null);
  const [currentColumnId, setCurrentColumnId] = useState<string | null>(null);
  
  const [cardTitle, setCardTitle] = useState('');
  const [cardDescription, setCardDescription] = useState('');

  useEffect(() => {
    loadKanban();
  }, [loadKanban]);

  const handleOpenAddModal = (columnId: string) => {
    setCurrentColumnId(columnId);
    setEditingCard(null);
    setCardTitle('');
    setCardDescription('');
    setModalOpen(true);
  };

  const handleOpenEditModal = (columnId: string, card: Card) => {
    setCurrentColumnId(columnId);
    setEditingCard({ columnId, card });
    setCardTitle(card.title);
    setCardDescription(card.description);
    setModalOpen(true);
  };

  const handleSubmitCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardTitle.trim()) return;

    if (editingCard) {
      updateCard(editingCard.card.id, cardTitle, cardDescription);
    } else if (currentColumnId) {
      addCard(currentColumnId, cardTitle, cardDescription);
    }

    setModalOpen(false);
    setCardTitle('');
    setCardDescription('');
  };

  const handleAddColumnPrompt = () => {
    const title = window.prompt("Column name:", "New Column");
    if (title && title.trim()) {
      addColumn(title.trim());
    }
  };

  const handleResetConfirm = () => {
    if (window.confirm("Reset the board and remove all columns and cards?")) {
      resetKanban();
    }
  };

  // --- DRAG AND DROP HANDLERS ---
  const handleCardDragStart = (e: React.DragEvent, cardId: string, sourceColumnId: string) => {
    e.stopPropagation();
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'card', cardId, sourceColumnId }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleColumnDragStart = (e: React.DragEvent, colId: string) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, button, textarea, a')) {
      e.preventDefault();
      return;
    }

    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'column', colId }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleCardDrop = (e: React.DragEvent, targetColumnId: string, targetCardIndex?: number) => {
    e.preventDefault();
    const dataStr = e.dataTransfer.getData('text/plain');
    if (!dataStr) return;

    try {
      const data = JSON.parse(dataStr);
      if (data.type === 'card') {
        const { cardId, sourceColumnId } = data;
        if (sourceColumnId === targetColumnId) {
          // Reorder within the same column.
          const column = kanbanColumns.find(c => c.id === targetColumnId);
          if (!column) return;

          const cards = [...column.cards];
          const cardIdx = cards.findIndex(c => c.id === cardId);
          if (cardIdx === -1) return;

          const [movedCard] = cards.splice(cardIdx, 1);
          const insertIdx = targetCardIndex !== undefined ? targetCardIndex : cards.length;
          cards.splice(insertIdx, 0, movedCard);

          const updatedColumns = kanbanColumns.map(col => 
            col.id === targetColumnId ? { ...col, cards } : col
          );
          saveKanban(updatedColumns);
        } else {
          // Move to another column.
          const sourceCol = kanbanColumns.find(c => c.id === sourceColumnId);
          const targetCol = kanbanColumns.find(c => c.id === targetColumnId);
          if (!sourceCol || !targetCol) return;

          const card = sourceCol.cards.find(c => c.id === cardId);
          if (!card) return;

          const updatedColumns = kanbanColumns.map(col => {
            if (col.id === sourceColumnId) {
              return { ...col, cards: col.cards.filter(c => c.id !== cardId) };
            }
            if (col.id === targetColumnId) {
              const cards = [...col.cards];
              const insertIdx = targetCardIndex !== undefined ? targetCardIndex : cards.length;
              cards.splice(insertIdx, 0, card);
              return { ...col, cards };
            }
            return col;
          });
          saveKanban(updatedColumns);
        }
      }
    } catch {
      // Ignore invalid drag data.
    }
  };

  const handleColumnDrop = (e: React.DragEvent, targetColId: string) => {
    e.preventDefault();
    const dataStr = e.dataTransfer.getData('text/plain');
    if (!dataStr) return;

    try {
      const data = JSON.parse(dataStr);
      if (data.type === 'column') {
        const { colId } = data;
        if (colId === targetColId) return;

        const colIdx = kanbanColumns.findIndex(c => c.id === colId);
        const targetIdx = kanbanColumns.findIndex(c => c.id === targetColId);
        if (colIdx === -1 || targetIdx === -1) return;

        const cols = [...kanbanColumns];
        const [movedCol] = cols.splice(colIdx, 1);
        cols.splice(targetIdx, 0, movedCol);

        saveKanban(cols);
      }
    } catch {
      // Ignore invalid drag data.
    }
  };

  return (
    <section className="kanban-page">
      <div className="kanban-toolbar">
        <h1>Kanban Board</h1>
        <div className="kanban-toolbar-actions">
          <button
            type="button"
            onClick={handleResetConfirm}
            className="kanban-icon-btn kanban-danger-btn"
          >
            <RefreshCw className="w-4 h-4" /> Reset Board
          </button>
          <button
            type="button"
            onClick={handleAddColumnPrompt}
            className="btn-main"
          >
            <Plus className="w-4 h-4" /> Add Column
          </button>
        </div>
      </div>

      <div className="kanban-board">
        {kanbanColumns.map((column) => (
          <section
            key={column.id}
            className="kanban-column"
            onDragOver={handleDragOver}
            onDrop={(e) => {
              // Diferenciar drop de card de drop de coluna
              const dataStr = e.dataTransfer.getData('text/plain');
              if (dataStr) {
                const data = JSON.parse(dataStr);
                if (data.type === 'column') {
                  handleColumnDrop(e, column.id);
                } else if (data.type === 'card') {
                  handleCardDrop(e, column.id);
                }
              }
            }}
          >
            <div
              className="kanban-column-header"
              draggable
              onDragStart={(e) => handleColumnDragStart(e, column.id)}
            >
              <input
                className="kanban-column-title"
                value={column.title}
                onChange={(e) => renameColumn(column.id, e.target.value)}
                maxLength={40}
              />
              <button
                type="button"
                onClick={() => removeColumn(column.id)}
                className="kanban-icon-btn kanban-danger-btn"
                title="Delete column"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div
              className="kanban-cards"
              onDragOver={handleDragOver}
              onDrop={(e) => handleCardDrop(e, column.id)}
            >
              {column.cards.length === 0 ? (
                <div className="kanban-cards-empty">
                  Drop cards here
                </div>
              ) : (
                column.cards.map((card, idx) => (
                  <article
                    key={card.id}
                    className="kanban-card"
                    draggable
                    onDragStart={(e) => handleCardDragStart(e, card.id, column.id)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => {
                      const dataStr = e.dataTransfer.getData('text/plain');
                      if (!dataStr) return;

                      try {
                        const data = JSON.parse(dataStr);
                        if (data.type === 'card') {
                          e.stopPropagation();
                          handleCardDrop(e, column.id, idx);
                        }
                      } catch {
                        // Ignore malformed drag payloads.
                      }
                    }}
                  >
                    <h3 className="kanban-card-title">
                      {card.title}
                    </h3>
                    {card.description && (
                      <p className="kanban-card-description">
                        {card.description}
                      </p>
                    )}
                    <div className="kanban-card-actions">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(column.id, card)}
                        className="kanban-card-edit"
                        title="Edit Card"
                      >
                        <Edit className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCard(column.id, card.id)}
                        className="kanban-card-delete"
                        title="Delete Card"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>

            {/* Column Footer */}
            <div className="kanban-column-footer">
              <button
              type="button"
              onClick={() => handleOpenAddModal(column.id)}
              className="kanban-add-card"
            >
              <Plus className="w-4 h-4" /> Add card
            </button>
            </div>
          </section>
        ))}
      </div>

      {/* Modal - Create/Edit Card */}
      {modalOpen && (
        <div
          className="kanban-modal open"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="kanban-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <h2>
              {editingCard ? 'Edit Card' : 'Create Card'}
            </h2>
            <form onSubmit={handleSubmitCard} className="kanban-modal-form">
              <div className="kanban-modal-field">
                <label htmlFor="card-title">Title</label>
                <input
                  id="card-title"
                  type="text"
                  maxLength={80}
                  required
                  value={cardTitle}
                  onChange={(e) => setCardTitle(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="kanban-modal-field">
                <label htmlFor="card-desc">Description</label>
                <textarea
                  id="card-desc"
                  rows={4}
                  maxLength={400}
                  value={cardDescription}
                  onChange={(e) => setCardDescription(e.target.value)}
                />
              </div>
              <div className="kanban-modal-actions">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="kanban-icon-btn"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-main"
                >
                  {editingCard ? 'Save Changes' : 'Save Card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default Kanban;
