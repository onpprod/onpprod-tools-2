import React from 'react';
import { Link } from 'react-router-dom';

const Home: React.FC = () => {
  return (
    <section className="hero h-[70vh] flex flex-col justify-center items-center text-center px-[10%]">
      <h1 className="text-[clamp(40px,8vw,100px)] font-bold tracking-tighter leading-[0.9] mb-6 bg-gradient-to-b from-white to-accent bg-clip-text text-transparent">
        ONPPROD<br />Universe
      </h1>
      <p className="max-w-[550px] text-text-muted leading-relaxed text-[clamp(16px,2vw,18px)] mb-10 font-extralight">
        A practical toolkit for developers focused on Industry 4.0.
      </p>
      <Link to="/features" className="btn-main inline-block bg-primary text-bg-deep px-[45px] py-[18px] rounded-full font-semibold text-sm tracking-wider uppercase border border-primary transition-all duration-400 hover:bg-transparent hover:text-primary hover:scale-105 hover:shadow-[0_0_40px_rgba(167,235,242,0.35)]">
        Explore System
      </Link>
    </section>
  );
};

export default Home;
