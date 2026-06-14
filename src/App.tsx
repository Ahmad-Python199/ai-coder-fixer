import React, { useState, useEffect } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "./lib/firebase";
import SignIn from "./components/SignIn";
import SignUp from "./components/SignUp";
import Workbench from "./components/Workbench";
import { motion, AnimatePresence } from "motion/react";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  // 1. Monitor authenticating session states
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthInitialized(true);
    });
    return () => unsubscribe();
  }, []);

  // 2. Capture mouse move to compute custom cosmic atmospheric glow
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  if (!authInitialized) {
    return (
      <div className="min-h-screen bg-[#0b1326] flex items-center justify-center text-[#dae2fd]">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-8 w-8 text-[#c3c0ff]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          <p className="text-xs font-mono uppercase tracking-widest text-[#c7c4d8]">Initializing Workbench Workspace...</p>
        </div>
      </div>
    );
  }

  // Renders Main Active Workbench if logged in
  if (user || isGuest) {
    return (
      <Workbench 
        userUid={user ? user.uid : "local-guest"} 
        userEmail={user ? (user.email || "developer@aifix.io") : "guest@localhost"} 
        isGuest={isGuest}
      />
    );
  }

  // Otherwise, render full login layout with atmospheric decoration codes
  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex items-center justify-center overflow-hidden relative">
      
      {/* 1. Atmospheric Ambient Background Glow */}
      <div 
        className="fixed w-[500px] h-[500px] bg-gradient-to-r from-[#4f46e5]/10 to-[#4edea3]/5 rounded-full blur-[120px] pointer-events-none z-0 transition-transform duration-300 ease-out"
        style={{
          left: `${mousePos.x}px`,
          top: `${mousePos.y}px`,
          transform: "translate(-50%, -50%)",
        }}
      />

      {/* Decorative cosmic glowing dust */}
      <div className="absolute inset-0 z-0 opacity-10 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[45%] h-[45%] bg-[#c3c0ff] rounded-full blur-[140px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[45%] h-[45%] bg-[#4edea3] rounded-full blur-[140px]" />
      </div>

      {/* 2. Left Side Code Decoration Block (exactly matching design requirement of mockup images) */}
      <div className="fixed top-12 left-12 opacity-5 hidden lg:block pointer-events-none select-none z-0">
        <pre className="font-mono text-[10px] leading-relaxed text-[#dae2fd]">
{`def analyze_vulnerabilities(code):
    results = []
    for line in code:
        if "eval(" in line:
            results.append("SEC_ERR_01")
    return results`}
        </pre>
      </div>

      {/* 3. Right Side Code Decoration Block */}
      <div className="fixed bottom-12 right-12 opacity-5 hidden lg:block pointer-events-none select-none z-0">
        <pre className="font-mono text-[10px] leading-relaxed text-[#dae2fd]">
{`interface AIModelConfig {
  temperature: number;
  maxTokens: 2048;
  mode: "STRICT" | "CREATIVE";
}`}
        </pre>
      </div>

      {/* 4. Foreground Content Form (Animates state toggling seamlessly with motion) */}
      <main className="relative z-10 w-full max-w-md px-4 flex items-center justify-center">
        <AnimatePresence mode="wait">
          {authMode === "signin" ? (
            <motion.div
              key="signin"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="w-full flex justify-center"
            >
              <SignIn 
                onToggleSignUp={() => setAuthMode("signup")}
                onSuccess={() => {}}
                onGuestLogin={() => setIsGuest(true)}
              />
            </motion.div>
          ) : (
            <motion.div
              key="signup"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="w-full flex justify-center"
            >
              <SignUp 
                onToggleSignIn={() => setAuthMode("signin")}
                onSuccess={() => {}}
                onGuestLogin={() => setIsGuest(true)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

    </div>
  );
}

