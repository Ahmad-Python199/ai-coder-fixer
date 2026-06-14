import React, { useState } from "react";
import { createUserWithEmailAndPassword, signInAnonymously } from "firebase/auth";
import { setDoc, doc, serverTimestamp } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../lib/firebase";
import { motion } from "motion/react";
import { User, Mail, Lock, Eye, EyeOff, ArrowRight, Terminal } from "lucide-react";

interface SignUpProps {
  onToggleSignIn: () => void;
  onSuccess: () => void;
  onGuestLogin?: () => void;
}

export default function SignUp({ onToggleSignIn, onSuccess, onGuestLogin }: SignUpProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    if (password.length < 6) {
      setError("Password must be at least 6 characters in length.");
      setLoading(false);
      return;
    }

    try {
      // 1. Create client Auth session
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      // 2. Build the associated profile record in Firestore
      const userPath = `users/${user.uid}`;
      try {
        await setDoc(doc(db, "users", user.uid), {
          uid: user.uid,
          fullName: fullName.trim(),
          email: email.trim(),
          createdAt: serverTimestamp(),
        });
      } catch (firestoreErr: any) {
        // Enforces full diagnostics fallback mandated by system rules
        handleFirestoreError(firestoreErr, OperationType.WRITE, userPath);
      }

      onSuccess();
    } catch (err: any) {
      console.error(err);
      let errMsg = "Failed to initialize developer account.";
      if (err.code === "auth/email-already-in-use") {
        errMsg = "An account with this email address already exists. Try signing in instead.";
      } else if (err.code === "auth/invalid-email") {
        errMsg = "The supplied email address format is invalid.";
      } else if (err.code === "auth/weak-password") {
        errMsg = "The password selected is too weak. Please choose a stronger password.";
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleGuestSignIn = async () => {
    if (onGuestLogin) {
      onGuestLogin();
    }
  };

  return (
    <div className="relative z-10 w-full max-w-[440px] px-4">
      {/* Centered Signup Card */}
      <div className="bg-[#171f33] border border-[#464555] rounded-xl p-10 shadow-2xl">
        <div className="mb-6 text-center">
          <h1 className="text-[#dae2fd] text-xl font-bold tracking-tight mb-1 font-sans">Initialize Developer Account</h1>
          <p className="text-xs text-[#c7c4d8]">Access AI-augmented debugging and refactoring tools.</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-[#93000a]/30 border border-[#fee4e2]/20 text-[#ffb4ab] text-xs rounded-lg font-mono">
            {error}
          </div>
        )}

        <form onSubmit={handleSignUp} className="space-y-4">
          {/* Full Name Field */}
          <div className="space-y-1">
            <label className="text-[11px] font-mono text-[#c7c4d8] flex items-center gap-1.5 uppercase" htmlFor="full-name">
              <User className="w-3.5 h-3.5" />
              Full Name
            </label>
            <input
              className="w-full bg-[#060e20] border border-[#464555] rounded-lg px-4 py-2.5 text-sm text-[#dae2fd] placeholder-[#464555] transition-all focus:outline-none focus:border-[#c3c0ff] focus:ring-1 focus:ring-[#c3c0ff]/20 font-medium"
              id="full-name"
              type="text"
              placeholder="Linus Torvalds"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          {/* Email Field */}
          <div className="space-y-1">
            <label className="text-[11px] font-mono text-[#c7c4d8] flex items-center gap-1.5 uppercase" htmlFor="email">
              <span className="text-[10px] font-bold">@</span>
              Email Address
            </label>
            <input
              className="w-full bg-[#060e20] border border-[#464555] rounded-lg px-4 py-2.5 text-sm text-[#dae2fd] placeholder-[#464555] transition-all focus:outline-none focus:border-[#c3c0ff] focus:ring-1 focus:ring-[#c3c0ff]/20 font-medium"
              id="email"
              type="email"
              placeholder="developer@aicodefixer.io"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {/* Password Field */}
          <div className="space-y-1">
            <label className="text-[11px] font-mono text-[#c7c4d8] flex items-center gap-1.5 uppercase" htmlFor="password">
              <Lock className="w-3.5 h-3.5" strokeWidth={2.5} />
              Password
            </label>
            <div className="relative">
              <input
                className="w-full bg-[#060e20] border border-[#464555] rounded-lg px-4 py-2.5 text-sm text-[#dae2fd] placeholder-[#464555] transition-all focus:outline-none focus:border-[#c3c0ff] focus:ring-1 focus:ring-[#c3c0ff]/20 font-medium"
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#c7c4d8] hover:text-[#c3c0ff] transition-colors"
              >
                {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              className="w-full bg-[#4f46e5] hover:opacity-90 active:scale-[0.98] text-[#dad7ff] py-2.5 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2"
              type="submit"
              disabled={loading}
            >
              {loading ? (
                <span>Initializing...</span>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleGuestSignIn}
              className="w-full border border-[#464555] bg-[#060e20] hover:bg-[#131b2e] text-[#dae2fd] py-2.5 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 mt-3"
              disabled={loading}
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              Continue as Guest
            </button>
          </div>
        </form>

        <div className="mt-6 pt-6 border-t border-[#464555] text-center">
          <p className="text-sm text-[#c7c4d8]">
            Already have an account?{" "}
            <button
              onClick={onToggleSignIn}
              className="text-[#c3c0ff] font-bold hover:underline transition-all"
            >
              Sign in instead
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
