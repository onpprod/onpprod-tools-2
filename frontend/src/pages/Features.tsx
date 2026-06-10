import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

const Features: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
          }
        });
      },
      { threshold: 0.1 }
    );

    const fadeElements = containerRef.current?.querySelectorAll('.fade-in');
    fadeElements?.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="showcase py-[50px] px-[8%] pb-[100px] flex flex-col gap-[60px] relative z-10" id="features">
      <h2 className="showcase-title fade-in text-2xl font-light text-text-muted text-left uppercase tracking-[5px] mb-5">
        Our Features
      </h2>

      {/* Feature 1: Bidding Monitor */}
      <div className="showcase-item fade-in flex flex-col lg:flex-row items-center gap-10 lg:gap-[60px]" id="monitor">
        <div className="showcase-text flex-1">
          <span className="block text-xs uppercase tracking-[3px] text-primary mb-5 font-semibold">Network Status</span>
          <h2 className="text-4xl font-normal mb-5 text-white">Bidding Monitor</h2>
          <p className="text-text-muted leading-relaxed font-light text-base mb-4">
            Track MQTT message flow and view active bids across the industrial ecosystem. Immersive dashboards transform complex data into clear views for agile decision-making.
          </p>
        </div>
        <div className="showcase-img flex-1.2 w-full max-w-[500px] lg:max-w-none">
          <div className="mockup-window w-full h-[280px] bg-bg-deep/60 rounded-xl border border-glass-border flex flex-col overflow-hidden shadow-2xl backdrop-blur-md transition-all duration-400 hover:scale-[1.02] hover:translate-y-[-5px] hover:border-primary/30 hover:shadow-[0_15px_50px_rgba(0,0,0,0.7),0_0_30px_rgba(167,235,242,0.1)]">
            <div className="mockup-header h-[35px] bg-white/3 border-b border-glass-border flex items-center px-[15px] gap-2">
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#ff5f56]"></div>
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#ffbd2e]"></div>
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#27c93f]"></div>
            </div>
            <div className="mockup-body flex-1 flex flex-col p-5 gap-5">
              <div className="mockup-grid grid grid-cols-2 gap-[15px]">
                <div className="mockup-box bg-surface/15 border border-glass-border rounded-lg p-4 h-20 flex flex-col justify-end gap-2.5">
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[30%]"></div>
                  <div className="s-line glow h-2 bg-gradient-to-r from-primary to-primary/5 shadow-[0_0_10px_rgba(167,235,242,0.35)] rounded-full w-[70%]"></div>
                </div>
                <div className="mockup-box bg-surface/15 border border-glass-border rounded-lg p-4 h-20 flex flex-col justify-end gap-2.5">
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[40%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[60%]"></div>
                </div>
              </div>
              <div className="mockup-box bg-surface/15 border border-glass-border rounded-lg p-4 flex-1 flex flex-col justify-end gap-2.5">
                <div className="mockup-chart-bar w-full h-full flex items-end gap-2">
                  <div className="bar flex-1 bg-accent-mid rounded-t h-[30%]"></div>
                  <div className="bar flex-1 bg-accent-mid rounded-t h-[50%]"></div>
                  <div className="bar active flex-1 bg-primary shadow-[0_0_15px_rgba(167,235,242,0.35)] rounded-t h-[90%]"></div>
                  <div className="bar flex-1 bg-accent-mid rounded-t h-[60%]"></div>
                  <div className="bar flex-1 bg-accent-mid rounded-t h-[40%]"></div>
                  <div className="bar active flex-1 bg-primary shadow-[0_0_15px_rgba(167,235,242,0.35)] rounded-t h-[75%]"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="divider w-full h-[1px] bg-gradient-to-r from-transparent via-accent-mid to-transparent my-5"></div>

      {/* Feature 2: Kanban Board */}
      <div className="showcase-item reverse fade-in flex flex-col lg:flex-row-reverse items-center gap-10 lg:gap-[60px]" id="kanban">
        <div className="showcase-text flex-1">
          <span className="block text-xs uppercase tracking-[3px] text-primary mb-5 font-semibold">Productivity</span>
          <h2 className="text-4xl font-normal mb-5 text-white">Kanban Board</h2>
          <p className="text-text-muted leading-relaxed font-light text-base mb-6">
            Organize tasks with drag-and-drop cards, custom columns, and local persistence in your browser.
          </p>
          <div className="mt-[18px]">
            <Link to="/kanban" className="btn-main inline-block bg-primary text-bg-deep px-[45px] py-[18px] rounded-full font-semibold text-sm tracking-wider uppercase border border-primary transition-all duration-400 hover:bg-transparent hover:text-primary hover:scale-105 hover:shadow-[0_0_40px_rgba(167,235,242,0.35)]">
              Open Kanban
            </Link>
          </div>
        </div>
        <div className="showcase-img flex-1.2 w-full max-w-[500px] lg:max-w-none">
          <div className="mockup-window w-full h-[280px] bg-bg-deep/60 rounded-xl border border-glass-border flex flex-col overflow-hidden shadow-2xl backdrop-blur-md transition-all duration-400 hover:scale-[1.02] hover:translate-y-[-5px] hover:border-primary/30 hover:shadow-[0_15px_50px_rgba(0,0,0,0.7),0_0_30px_rgba(167,235,242,0.1)]">
            <div className="mockup-header h-[35px] bg-white/3 border-b border-glass-border flex items-center px-[15px] gap-2">
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#ff5f56]"></div>
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#ffbd2e]"></div>
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#27c93f]"></div>
            </div>
            <div className="mockup-body mockup-kanban p-5 gap-3 grid grid-cols-3">
              <div className="mockup-kanban-col border border-glass-border rounded-lg bg-surface/15 p-2.5 flex flex-col gap-2">
                <div className="mockup-kanban-col-title text-[11px] uppercase tracking-wider text-primary font-semibold">To Do</div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line glow h-2 bg-gradient-to-r from-primary to-primary/5 rounded-full w-[75%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[95%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[60%]"></div>
                </div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[70%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[85%]"></div>
                </div>
              </div>
              <div className="mockup-kanban-col border border-glass-border rounded-lg bg-surface/15 p-2.5 flex flex-col gap-2">
                <div className="mockup-kanban-col-title text-[11px] uppercase tracking-wider text-primary font-semibold">In Progress</div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line glow h-2 bg-gradient-to-r from-primary to-primary/5 rounded-full w-[78%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[90%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[65%]"></div>
                </div>
              </div>
              <div className="mockup-kanban-col border border-glass-border rounded-lg bg-surface/15 p-2.5 flex flex-col gap-2">
                <div className="mockup-kanban-col-title text-[11px] uppercase tracking-wider text-primary font-semibold">Done</div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[72%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[88%]"></div>
                </div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line glow h-2 bg-gradient-to-r from-primary to-primary/5 rounded-full w-[66%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[80%]"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="divider w-full h-[1px] bg-gradient-to-r from-transparent via-accent-mid to-transparent my-5"></div>

      {/* Feature 3: Planning Poker */}
      <div className="showcase-item fade-in flex flex-col lg:flex-row items-center gap-10 lg:gap-[60px]" id="planning-poker">
        <div className="showcase-text flex-1">
          <span className="block text-xs uppercase tracking-[3px] text-primary mb-5 font-semibold">Collaboration</span>
          <h2 className="text-4xl font-normal mb-5 text-white">Planning Poker</h2>
          <p className="text-text-muted leading-relaxed font-light text-base mb-6">
            Create and join estimation rooms with sharable IDs, secret votes, reveal phase, observer mode, and a quick reset for the next round.
          </p>
          <div className="mt-[18px]">
            <Link to="/poker" className="btn-main inline-block bg-primary text-bg-deep px-[45px] py-[18px] rounded-full font-semibold text-sm tracking-wider uppercase border border-primary transition-all duration-400 hover:bg-transparent hover:text-primary hover:scale-105 hover:shadow-[0_0_40px_rgba(167,235,242,0.35)]">
              Open Planning Poker
            </Link>
          </div>
        </div>
        <div className="showcase-img flex-1.2 w-full max-w-[500px] lg:max-w-none">
          <div className="mockup-window w-full h-[280px] bg-bg-deep/60 rounded-xl border border-glass-border flex flex-col overflow-hidden shadow-2xl backdrop-blur-md transition-all duration-400 hover:scale-[1.02] hover:translate-y-[-5px] hover:border-primary/30 hover:shadow-[0_15px_50px_rgba(0,0,0,0.7),0_0_30px_rgba(167,235,242,0.1)]">
            <div className="mockup-header h-[35px] bg-white/3 border-b border-glass-border flex items-center px-[15px] gap-2">
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#ff5f56]"></div>
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#ffbd2e]"></div>
              <div className="mockup-dot w-2.5 h-2.5 rounded-full bg-[#27c93f]"></div>
            </div>
            <div className="mockup-body mockup-kanban p-5 gap-3 grid grid-cols-3">
              <div className="mockup-kanban-col border border-glass-border rounded-lg bg-surface/15 p-2.5 flex flex-col gap-2">
                <div className="mockup-kanban-col-title text-[11px] uppercase tracking-wider text-primary font-semibold">Members</div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[80%]"></div>
                  <div className="s-line glow h-2 bg-gradient-to-r from-primary to-primary/5 rounded-full w-[45%]"></div>
                </div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[76%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[40%]"></div>
                </div>
              </div>
              <div className="mockup-kanban-col border border-glass-border rounded-lg bg-surface/15 p-2.5 flex flex-col gap-2">
                <div className="mockup-kanban-col-title text-[11px] uppercase tracking-wider text-primary font-semibold">Votes</div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line glow h-2 bg-gradient-to-r from-primary to-primary/5 rounded-full w-[32%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[28%]"></div>
                </div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[22%]"></div>
                  <div className="s-line glow h-2 bg-gradient-to-r from-primary to-primary/5 rounded-full w-[38%]"></div>
                </div>
              </div>
              <div className="mockup-kanban-col border border-glass-border rounded-lg bg-surface/15 p-2.5 flex flex-col gap-2">
                <div className="mockup-kanban-col-title text-[11px] uppercase tracking-wider text-primary font-semibold">Deck</div>
                <div className="mockup-kanban-card border border-accent/20 rounded-md bg-bg-deep/45 p-2 flex flex-col gap-1.5">
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[100%]"></div>
                  <div className="s-line h-2 bg-accent/12 rounded-full w-[100%]"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Features;
