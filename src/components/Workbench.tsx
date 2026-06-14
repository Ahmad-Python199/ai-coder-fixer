import React, { useState, useEffect, useRef } from "react";
import { collection, query, orderBy, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp, getDoc } from "firebase/firestore";
import { signOut } from "firebase/auth";
import { auth, db, handleFirestoreError, OperationType } from "../lib/firebase";
import { SupportedLanguage, CodeFixHistory, WorkbenchSettings } from "../types";
import { LANGUAGES } from "../lib/languages";
import { 
  Code2, 
  History, 
  Settings, 
  HelpCircle, 
  LogOut, 
  Trash2, 
  Sparkles, 
  Copy, 
  Check, 
  ChevronDown, 
  Sun, 
  Moon, 
  RefreshCw, 
  CheckCircle2, 
  FileCode2, 
  ShieldAlert, 
  Gauge, 
  Compass, 
  CheckSquare, 
  Info,
  Terminal,
  Moon as Night,
  Play
} from "lucide-react";

interface WorkbenchProps {
  userUid: string;
  userEmail: string;
  isGuest?: boolean;
}

export default function Workbench({ userUid, userEmail, isGuest }: WorkbenchProps) {
  // Navigation State
  const [activeTab, setActiveTab] = useState<"editor" | "history" | "settings" | "help">("editor");

  // User profile loaded from Fire store
  const [profileName, setProfileName] = useState("Developer");

  // Code Editor State
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>("Python");
  const [inputCode, setInputCode] = useState("");
  const [fixedCode, setFixedCode] = useState("");
  const [summary, setSummary] = useState<string[]>([]);
  const [explanation, setExplanation] = useState("");

  // UI state managers
  const [analyzing, setAnalyzing] = useState(false);
  const [currentHistoryItem, setCurrentHistoryItem] = useState<CodeFixHistory | null>(null);
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
  const [languageSelectorOpen, setLanguageSelectorOpen] = useState(false);
  const [inputCopied, setInputCopied] = useState(false);
  const [outputCopied, setOutputCopied] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");

  // Workbench Settings State (stored local/reactive)
  const [settings, setSettings] = useState<WorkbenchSettings>({
    mode: "STRICT",
    customPrompt: ""
  });

  // History lists
  const [historyList, setHistoryList] = useState<CodeFixHistory[]>([]);

  // Code Run / Execution States
  const [exeTab, setExeTab] = useState<"ai" | "run">("ai");
  const [runTarget, setRunTarget] = useState<"input" | "fixed">("input");
  const [stdinInput, setStdinInput] = useState("5");
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<{
    stdout: string;
    stderr: string;
    exitCode: number;
    logs: string;
  } | null>(null);

  // Set default code preset on mount and language toggles
  useEffect(() => {
    const metaObj = LANGUAGES.find(lang => lang.id === selectedLanguage);
    if (metaObj) {
      setInputCode(metaObj.sampleCode);
    }
    // Clean outputs on language switch
    setFixedCode("");
    setSummary([]);
    setExplanation("");
    setCurrentHistoryItem(null);
    setErrorBanner("");
    setRunResult(null);
    setExeTab("ai");
    // Default stdin to 5 if selected language is python (good for factorial) else empty
    setStdinInput(selectedLanguage === "Python" ? "5" : "");
  }, [selectedLanguage]);

  // Load User Profile Name on startup
  useEffect(() => {
    if (!userUid || isGuest) return;
    const fetchProfile = async () => {
      try {
        const docRef = doc(db, "users", userUid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setProfileName(docSnap.data().fullName || "Developer");
        } else {
          // Auto-initialize profile document for newly authenticated users (such as Google Sign-In users)
          const displayName = auth.currentUser?.displayName || userEmail.split("@")[0] || "Developer";
          const newProfile = {
            uid: userUid,
            fullName: displayName,
            email: userEmail,
            createdAt: serverTimestamp()
          };
          await setDoc(docRef, newProfile);
          setProfileName(displayName);
        }
      } catch (err) {
        console.warn("Failed to fetch user profiles:", err);
      }
    };
    fetchProfile();
  }, [userUid, userEmail]);

  // Read code fix history per developer chronologically safely
  useEffect(() => {
    if (!userUid || isGuest) return;

    const historyPath = `users/${userUid}/history`;
    const q = query(
      collection(db, "users", userUid, "history"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: CodeFixHistory[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          items.push({
            id: docSnap.id,
            userId: data.userId,
            originalCode: data.originalCode,
            fixedCode: data.fixedCode,
            summary: data.summary || [],
            explanation: data.explanation || "",
            language: data.language,
            createdAt: data.createdAt ? (data.createdAt.toDate?.() || new Date(data.createdAt)).toISOString() : new Date().toISOString()
          });
        });
        setHistoryList(items);
      },
      (error) => {
        // Enforce phase 3 guidelines of the Firebase skill
        handleFirestoreError(error, OperationType.LIST, historyPath);
      }
    );

    return () => unsubscribe();
  }, [userUid]);

  // REST Backend analyze command caller
  const handleAnalyzeWithAI = async () => {
    if (!inputCode.trim()) {
      setErrorBanner("Please input some code to evaluate.");
      return;
    }

    setAnalyzing(true);
    setErrorBanner("");

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: inputCode,
          language: selectedLanguage,
          mode: settings.mode,
          customPrompt: settings.customPrompt
        })
      });

      const responseData = await response.json();

      if (!response.ok) {
        throw new Error(responseData.error || "Failed to analyze code successfully.");
      }

      setFixedCode(responseData.fixedCode || "");
      setSummary(responseData.summary || []);
      setExplanation(responseData.explanation || "");

      // Safe write to user subcollection
      if (!isGuest) {
        const itemId = `fix_${Date.now()}`;
        const recordPath = `users/${userUid}/history/${itemId}`;
        
        try {
          await setDoc(doc(db, "users", userUid, "history", itemId), {
            id: itemId,
            userId: userUid,
            originalCode: inputCode,
            fixedCode: responseData.fixedCode || "",
            summary: responseData.summary || [],
            explanation: responseData.explanation || "",
            language: selectedLanguage,
            createdAt: serverTimestamp()
          });
        } catch (firestoreErr) {
          handleFirestoreError(firestoreErr, OperationType.WRITE, recordPath);
        }
      }

    } catch (err: any) {
      console.error(err);
      setErrorBanner(err.message || "An unexpected communication error occurred.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleClearCode = () => {
    setInputCode("");
    setFixedCode("");
    setSummary([]);
    setExplanation("");
    setCurrentHistoryItem(null);
    setErrorBanner("");
    setRunResult(null);
    setExeTab("ai");
  };

  const handleRunCode = async () => {
    const codeToRun = runTarget === "input" ? inputCode : fixedCode;
    if (!codeToRun.trim()) {
      setErrorBanner(`The ${runTarget === "input" ? "Your Code" : "Improved Code"} contains no instructions to execute.`);
      return;
    }

    setRunning(true);
    setErrorBanner("");

    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: codeToRun,
          language: selectedLanguage,
          stdin: stdinInput
        })
      });

      const responseData = await response.json();

      if (!response.ok) {
        throw new Error(responseData.error || "Failed to execute code program successfully.");
      }

      setRunResult({
        stdout: responseData.stdout || "",
        stderr: responseData.stderr || "",
        exitCode: responseData.exitCode !== undefined ? responseData.exitCode : 0,
        logs: responseData.logs || "Execution finished."
      });
    } catch (err: any) {
      console.error(err);
      setErrorBanner(err.message || "An unexpected dynamic runner error occurred.");
    } finally {
      setRunning(false);
    }
  };

  const handleCopyCode = (text: string, isInput: boolean) => {
    navigator.clipboard.writeText(text);
    if (isInput) {
      setInputCopied(true);
      setTimeout(() => setInputCopied(false), 2000);
    } else {
      setOutputCopied(true);
      setTimeout(() => setOutputCopied(false), 2000);
    }
  };

  const handleHistoryItemSelect = (item: CodeFixHistory) => {
    setSelectedLanguage(item.language as SupportedLanguage);
    setInputCode(item.originalCode);
    setFixedCode(item.fixedCode);
    setSummary(item.summary);
    setExplanation(item.explanation || "");
    setCurrentHistoryItem(item);
    setActiveTab("editor");
  };

  const handleDeleteHistoryItem = async (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGuest) return;
    const recordPath = `users/${userUid}/history/${itemId}`;
    try {
      await deleteDoc(doc(db, "users", userUid, "history", itemId));
    } catch (firestoreErr) {
      handleFirestoreError(firestoreErr, OperationType.DELETE, recordPath);
    }
  };

  const handleLogout = async () => {
    if (isGuest) {
      window.location.reload();
      return;
    }
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Sign out process failed:", err);
    }
  };

  // Compute live lines inside code buffers for dynamic visual gutter line numbering
  const inputLineCount = inputCode.split("\n").length;
  const fixedLineCount = fixedCode ? fixedCode.split("\n").length : 1;

  return (
    <div className="min-h-screen w-full flex bg-[#0b1326] text-[#dae2fd] font-sans antialiased overflow-hidden">
      
      {/* Side Navigation Rail (Exactly mimicking screen layout 3) */}
      <aside className="w-[260px] bg-[#0b1326] border-r border-[#464555] py-4 flex-col fixed left-0 top-0 h-full z-40 hidden md:flex">
        {/* Workspace Brand Block */}
        <div className="px-6 mb-10">
          <div className="flex items-center gap-2">
            <Code2 className="text-[#c3c0ff] h-6 w-6" />
            <h1 className="text-lg font-bold text-[#c3c0ff] tracking-tight font-sans">Code Workbench</h1>
          </div>
          <p className="text-[11px] font-mono text-[#c7c4d8] mt-1 uppercase tracking-wider">AI Fixer v1.0.4</p>
        </div>

        {/* Tab Items */}
        <nav className="flex-grow px-2 space-y-1">
          <button
            onClick={() => setActiveTab("editor")}
            className={`w-full text-left flex items-center gap-3 p-3 rounded-xl transition-all font-mono text-[11px] uppercase tracking-wider ${
              activeTab === "editor"
                ? "bg-[#4f46e5] text-[#dad7ff] font-semibold"
                : "text-[#c7c4d8] hover:text-[#dae2fd] hover:bg-[#222a3d]/50"
            }`}
          >
            <Code2 className="w-4 h-4" />
            <span>Editor</span>
          </button>

          <button
            onClick={() => setActiveTab("history")}
            className={`w-full text-left flex items-center gap-3 p-3 rounded-xl transition-all font-mono text-[11px] uppercase tracking-wider ${
              activeTab === "history"
                ? "bg-[#4f46e5] text-[#dad7ff] font-semibold"
                : "text-[#c7c4d8] hover:text-[#dae2fd] hover:bg-[#222a3d]/50"
            }`}
          >
            <History className="w-4 h-4" />
            <span>History</span>
          </button>

          <button
            onClick={() => setActiveTab("settings")}
            className={`w-full text-left flex items-center gap-3 p-3 rounded-xl transition-all font-mono text-[11px] uppercase tracking-wider ${
              activeTab === "settings"
                ? "bg-[#4f46e5] text-[#dad7ff] font-semibold"
                : "text-[#c7c4d8] hover:text-[#dae2fd] hover:bg-[#222a3d]/50"
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>

          <button
            onClick={() => setActiveTab("help")}
            className={`w-full text-left flex items-center gap-3 p-3 rounded-xl transition-all font-mono text-[11px] uppercase tracking-wider ${
              activeTab === "help"
                ? "bg-[#4f46e5] text-[#dad7ff] font-semibold"
                : "text-[#c7c4d8] hover:text-[#dae2fd] hover:bg-[#222a3d]/50"
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Help</span>
          </button>
        </nav>

        {/* User logout block */}
        <div className="mt-auto px-4 pt-4 border-t border-[#464555]/60 flex flex-col gap-2">
          <div className="px-2 py-1">
            <p className="text-[11px] text-[#c7c4d8] truncate font-medium">Signed as</p>
            <p className="text-xs text-[#dae2fd] font-semibold truncate">{userEmail}</p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full text-[11px] text-[#c7c4d8] hover:text-[#dae2fd] flex items-center gap-3 p-3 rounded-xl hover:bg-[#93000a]/10 transition-colors uppercase tracking-wider font-mono font-medium"
          >
            <LogOut className="w-4 h-4 text-rose-400" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-grow md:ml-[260px] min-h-screen flex flex-col bg-[#0b1326] relative overflow-y-auto">
        
        {/* Top Header Navigation Panel */}
        <header className="flex justify-between items-center w-full h-16 px-6 bg-[#131b2e] border-b border-[#464555] z-30">
          <div className="flex items-center gap-4">
            {/* Mobile Sidebar Hamburger Toggle if screen shrinks */}
            <h1 className="text-lg font-bold tracking-tight text-[#dae2fd] font-sans flex items-center gap-2">
              <span>AI Code Fixer</span>
              <span className="text-[10px] font-mono py-0.5 px-2 bg-[#222a3d] border border-[#464555] text-[#c3c0ff] rounded-full uppercase tracking-widest hidden sm:inline-block">
                {activeTab}
              </span>
            </h1>
          </div>

          {/* Core tools control row */}
          <div className="flex items-center gap-4">
            {/* Dynamic model name status */}
            <span className="text-[11px] font-mono text-[#c7c4d8] tracking-widest uppercase hidden lg:inline-block">
              Engine: gemini-3.5-flash
            </span>

            {activeTab === "editor" && (
              <>
                {/* Language Select Pill Dropdown (Mimicking mock layout 3) */}
                <div className="relative">
                  <button
                    onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
                    className="flex items-center gap-2 bg-[#2d3449] px-4 py-1.5 rounded-full border border-[#464555] hover:bg-[#31394d] active:scale-95 transition-all text-xs font-medium cursor-pointer"
                  >
                    <img
                      alt="USA"
                      className="w-4 h-3 rounded-sm object-cover"
                      src="https://lh3.googleusercontent.com/aida-public/AB6AXuDutSqoDGMkEFZsBZqSzEkvgRMeUe4539tC9mC1P6Z_INwgxmTU1HVt2LhF0ujcQ5fKxIs6Qs9cDwrWk47fx7wnv6y0B4DUO0a89j-SpYx9SBAzGOQtSYoNBdbqqbg3qmLMr-htBhcFZ-mYXV6PGo3fuIg5HJVOD8zqfpggz3ac83w4xeqZH4Vhij0Ml_Yx_MUWSV-nsH99xS5qWC9xq83uv2QO31_YKNdsiLwA_axLdMVwLs3bdvY0aUEbQN8wKLfxUMNzZ6WEX_xQ"
                    />
                    <span>{selectedLanguage}</span>
                    <ChevronDown className="w-3 h-3 text-[#c7c4d8]" />
                  </button>

                  {/* Dropdown list */}
                  {isLangDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-44 bg-[#171f33] border border-[#464555] rounded-xl shadow-2xl overflow-hidden py-1 z-50 animate-fadeIn select-none">
                      {LANGUAGES.map((lang) => (
                        <button
                          key={lang.id}
                          onClick={() => {
                            setSelectedLanguage(lang.id);
                            setIsLangDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-xs flex items-center justify-between hover:bg-[#222a3d] transition-colors ${
                            selectedLanguage === lang.id ? "text-[#c3c0ff] bg-[#222a3d]/40 font-medium" : "text-[#dae2fd]"
                          }`}
                        >
                          <span>{lang.name}</span>
                          {selectedLanguage === lang.id && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Primary Action Button: "Analyze with AI" */}
                <button
                  onClick={handleAnalyzeWithAI}
                  disabled={analyzing}
                  className="bg-[#c3c0ff] text-[#1d00a5] px-5 py-2 rounded-full font-bold text-xs hover:opacity-95 active:scale-95 transition-all shadow-[0_0_20px_-5px_rgba(195,192,255,0.35)] flex items-center gap-1.5"
                >
                  {analyzing ? (
                    <>
                      <RefreshCw className="animate-spin w-3.5 h-3.5" />
                      <span>Analyzing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 fill-current" />
                      <span>Analyze with AI</span>
                    </>
                  )}
                </button>
              </>
            )}

            {/* Aesthetic Theme Switch Buttons */}
            <div className="flex items-center gap-0.5 border border-[#464555]/50 bg-[#060e20] p-1 rounded-full">
              <button 
                onClick={() => setErrorBanner("Pro-Developer Dark mode is active for peak performance eye care.")}
                className="p-1.5 bg-[#4f46e5]/20 text-[#c3c0ff] rounded-full hover:text-[#dae2fd]"
              >
                <Moon className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => setErrorBanner("Pro-Developer Dark mode is locked for code workspace rendering safety.")}
                className="p-1.5 text-[#c7c4d8] hover:bg-[#222a3d] rounded-full"
              >
                <Sun className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Global Warning / Diagnostics error banners if any */}
        {errorBanner && (
          <div className="m-4 p-4 bg-[#93000a]/20 border border-[#fee4e2]/20 text-[#ffb4ab] text-xs font-mono rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button onClick={() => setErrorBanner("")} className="text-[#c7c4d8] hover:text-[#dae2fd] font-mono text-[10px] uppercase font-bold p-1">
              Dismiss
            </button>
          </div>
        )}

        {/* MAIN VIEWS SWITCH CONTAINER */}
        <section className="flex-grow p-6 flex flex-col h-[calc(100vh-4rem)] max-w-[1440px] mx-auto w-full overflow-hidden">
          
          {/* ================= EDITOR VIEW (DUAL PANEL WORKPLACE) ================= */}
          {activeTab === "editor" && (
            <div className="flex-grow flex flex-col lg:flex-row gap-6 w-full h-full overflow-hidden pb-12">
              
              {/* Left Column Box: Original Source Code */}
              <div className="flex-1 flex flex-col bg-[#131b2e] rounded-xl border border-[#464555] overflow-hidden min-h-[300px]">
                <div className="flex items-center justify-between px-4 py-3 bg-[#2d3449]/40 border-b border-[#464555]">
                  <div className="flex items-center gap-2">
                    <Code2 className="text-[#c3c0ff] w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#dae2fd]">Your Code</span>
                  </div>
                  <button 
                    onClick={handleClearCode}
                    className="p-1.5 text-[#c7c4d8] hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-all"
                    title="Clear editor"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Editor Area with dynamic line counts gutter */}
                <div className="flex-grow flex bg-[#060e20] text-sm overflow-auto text-[13px] font-mono font-medium leading-relaxed">
                  {/* Dynamic line number gutter */}
                  <div className="py-4 select-none text-right pr-3 pl-4 border-r border-[#464555] text-[#464555] bg-[#060e20] tracking-tight min-w-[3.5rem] font-medium leading-[22px]">
                    {Array.from({ length: inputLineCount }, (_, i) => (
                      <div key={i}>{i + 1}</div>
                    ))}
                  </div>

                  {/* Code editor raw textarea input */}
                  <textarea
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value)}
                    placeholder={LANGUAGES.find(lang => lang.id === selectedLanguage)?.placeholder || "Paste or type here..."}
                    className="flex-grow bg-[#060e20] text-[#dae2fd] p-4 font-mono focus:outline-none resize-none overflow-y-auto whitespace-pre leading-[22px] font-medium caret-[#c3c0ff]"
                  />
                </div>

                {/* Bottom interactive action triggers */}
                <div className="p-4 flex justify-between items-center bg-[#060e20] border-t border-[#464555]">
                  <p className="text-[10px] font-mono text-[#c7c4d8]/40">Lines: {inputLineCount}</p>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={handleClearCode}
                      className="bg-[#222a3d] text-[#dae2fd] px-3 py-1.5 rounded-lg text-xs hover:bg-[#31394d] border border-[#464555] transition-colors flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Code</span>
                    </button>
                    <button
                      onClick={() => handleCopyCode(inputCode, true)}
                      className="bg-[#4f46e5]/10 text-[#c3c0ff] hover:bg-[#4f46e5]/20 border border-[#4f46e5]/30 px-3 py-1.5 rounded-lg text-xs transition-colors flex items-center gap-1.5 font-medium"
                    >
                      {inputCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{inputCopied ? "Copied" : "Copy Code"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column Stack: Optimized Output & Correction Summaries */}
              <div className="flex-1 flex flex-col gap-4 h-full overflow-hidden">
                
                {/* Mode Toggle Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#464555]/60 pb-3 shrink-0">
                  <div className="flex gap-2 p-1 bg-[#131b2e] border border-[#464555] rounded-xl self-start">
                    <button
                      onClick={() => setExeTab("ai")}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium tracking-wider uppercase transition-all ${
                        exeTab === "ai"
                          ? "bg-[#4f46e5]/20 text-[#c3c0ff] border border-[#c3c0ff]/30 shadow-inner"
                          : "text-[#c7c4d8] hover:text-[#dae2fd]"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>AI Fixer Output</span>
                    </button>
                    <button
                      onClick={() => setExeTab("run")}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium tracking-wider uppercase transition-all ${
                        exeTab === "run"
                          ? "bg-[#4f46e5]/20 text-[#c3c0ff] border border-[#c3c0ff]/30 shadow-inner"
                          : "text-[#c7c4d8] hover:text-[#dae2fd]"
                      }`}
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      <span>Interactive Sandbox</span>
                    </button>
                  </div>
                  {exeTab === "run" && (
                    <div className="flex items-center gap-2">
                       <span className="text-[10px] font-mono text-[#c7c4d8]/60 uppercase">Target:</span>
                       <select
                         value={runTarget}
                         onChange={(e) => setRunTarget(e.target.value as "input" | "fixed")}
                         className="bg-[#2d3449] border border-[#464555] text-xs px-2.5 py-1 rounded-lg text-[#dae2fd] focus:outline-none"
                       >
                         <option value="input">Execution: Your Input Code</option>
                         <option value="fixed" disabled={!fixedCode}>Execution: AI Improved Code</option>
                       </select>
                    </div>
                  )}
                </div>

                {exeTab === "ai" ? (
                  <div className="flex-1 flex flex-col gap-6 overflow-hidden h-full">
                    {/* Upper Box: Improved Syntax highlight output code */}
                    <div className="flex-1 flex flex-col bg-[#131b2e] rounded-xl border border-[#464555] overflow-hidden min-h-[220px]">
                      <div className="flex items-center justify-between px-4 py-2.5 bg-[#2d3449]/40 border-b border-[#464555]">
                        <div className="flex items-center gap-2">
                          <Sparkles className="text-[#4edea3] w-4 h-4 fill-[#4edea3]/20" />
                          <span className="text-xs font-bold uppercase tracking-wider text-[#dae2fd]">Fixed / Improved Code</span>
                        </div>
                        {fixedCode && (
                          <button
                            onClick={() => handleCopyCode(fixedCode, false)}
                            className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-[#dae2fd] hover:bg-[#222a3d] rounded-lg border border-[#464555] transition-all font-mono font-medium"
                          >
                            {outputCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>Copy Code</span>
                          </button>
                        )}
                      </div>

                      <div className="flex-grow flex bg-[#060e20] text-sm overflow-auto text-[13px] font-mono leading-relaxed">
                        {/* Output Line gutter */}
                        <div className="py-4 select-none text-right pr-3 pl-4 border-r border-[#464555] text-[#464555] bg-[#060e20] tracking-tight min-w-[3.5rem] font-medium leading-[22px]">
                          {Array.from({ length: fixedLineCount }, (_, i) => (
                            <div key={i}>{i + 1}</div>
                          ))}
                        </div>

                        <pre className="flex-grow p-4 text-[#dae2fd] whitespace-pre overflow-y-auto leading-[22px] font-medium selection:bg-[#4f46e5]/50 overflow-x-auto text-[13px] tracking-normal font-mono">
                          {fixedCode ? (
                            <code>{fixedCode}</code>
                          ) : (
                            <div className="text-[#464555]/60 italic flex flex-col items-center justify-center h-full gap-2">
                              <Terminal className="w-8 h-8 opacity-20" />
                              <span>Correction workbench idle. Press 'Analyze with AI' to trigger optimization.</span>
                            </div>
                          )}
                        </pre>
                      </div>
                    </div>

                    {/* Lower Box: Corrections Summary checklist & Technical feedback */}
                    <div className="h-[200px] lg:h-[220px] bg-[#131b2e] rounded-xl border border-[#464555] overflow-hidden flex flex-col shrink-0">
                      <div className="px-4 py-2.5 bg-[#2d3449]/40 border-b border-[#464555] flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileCode2 className="text-[#c3c0ff] w-4 h-4" />
                          <span className="text-xs font-bold uppercase tracking-wider text-[#dae2fd]">Summary</span>
                        </div>
                        {explanation && (
                          <button 
                            onClick={() => setErrorBanner(explanation)}
                            className="text-[10px] font-mono text-[#c3c0ff] hover:underline"
                          >
                            Deep Tech-Dive
                          </button>
                        )}
                      </div>

                      <div className="flex-grow p-4 overflow-y-auto space-y-2.5 bg-[#131b2e] scrollbar-hide">
                        {summary.length > 0 ? (
                          summary.map((point, index) => (
                            <div
                              key={index}
                              className="flex items-start gap-3 p-3 rounded-lg bg-[#060e20] border-l-4 border-[#4edea3]"
                            >
                              <CheckCircle2 className="text-[#4edea3] w-4 h-4 mt-0.5 shrink-0 fill-[#4edea3]/10" />
                              <p className="text-xs text-[#dae2fd] leading-relaxed font-sans">{point}</p>
                            </div>
                          ))
                        ) : (
                          <div className="h-full flex items-center justify-center text-xs text-[#464555]/60 italic">
                            No corrections summary computed. Output binds on analysis completes.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col gap-4 overflow-hidden h-full pb-3">
                    {/* Inputs and Actions bar */}
                    <div className="bg-[#131b2e] p-4 rounded-xl border border-[#464555] flex flex-col md:flex-row gap-4 shrink-0">
                      <div className="flex-1 flex flex-col gap-1.5">
                        <label htmlFor="stdin" className="text-[11px] font-mono text-[#c7c4d8] uppercase tracking-wider">
                          Standard Input (stdin)
                        </label>
                        <input
                          id="stdin"
                          type="text"
                          value={stdinInput}
                          onChange={(e) => setStdinInput(e.target.value)}
                          placeholder="Provide text input feeds (e.g. 5)"
                          className="bg-[#060e20] border border-[#464555] px-3 py-1.5 rounded-lg text-xs font-mono text-[#dae2fd] placeholder-[#464555] focus:outline-none focus:border-[#c3c0ff]"
                        />
                      </div>
                      <div className="flex items-end">
                        <button
                          onClick={handleRunCode}
                          disabled={running}
                          className="w-full md:w-auto bg-[#4edea3] hover:bg-[#3ec48f] text-[#052115] font-bold text-xs px-5 py-2.5 rounded-lg active:scale-95 transition-all shadow-[0_0_15px_rgba(78,222,163,0.2)] flex items-center justify-center gap-2"
                        >
                          {running ? (
                            <>
                              <RefreshCw className="animate-spin w-3.5 h-3.5" />
                              <span>Compiling & Running...</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-[#052115]" />
                              <span>Run {runTarget === "input" ? "Your Code" : "Improved Code"}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Terminal console frame */}
                    <div className="flex-grow flex flex-col bg-[#050914] rounded-xl border border-[#464555] overflow-hidden min-h-[220px]">
                      <div className="flex items-center justify-between px-4 py-2 bg-[#121824] border-b border-[#464555]">
                        <div className="flex items-center gap-2">
                          <div className="flex gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                          </div>
                          <span className="text-[10px] font-mono text-[#c7c4d8]/60 ml-2">guest@aistudio-sandbox:~$</span>
                        </div>
                        <div className="flex items-center gap-3">
                          {runResult && (
                            <div className="flex gap-4">
                              <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                                runResult.exitCode === 0 
                                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                                  : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                              }`}>
                                Exit: {runResult.exitCode}
                              </span>
                            </div>
                          )}
                          <button
                            onClick={() => setRunResult(null)}
                            className="text-[10px] font-mono text-[#c7c4d8]/40 hover:text-rose-400 transition-all font-semibold"
                          >
                            Clear Terminal
                          </button>
                        </div>
                      </div>

                      {/* Console Print Outlets */}
                      <div className="flex-grow p-4 font-mono text-xs overflow-y-auto leading-relaxed h-[180px]">
                        {runResult ? (
                          <div className="space-y-4">
                            {/* Engine compiler traces */}
                            <div className="text-[#c7c4d8]/40 text-[10.5px] border-b border-[#464555]/30 pb-2 flex justify-between">
                              <span>{runResult.logs}</span>
                              <span>Target: {runTarget === "input" ? "Your Code" : "Improved Code"} ({selectedLanguage})</span>
                            </div>

                            {/* Stdout / Outputs standard */}
                            {runResult.stdout && (
                              <div className="text-emerald-400 whitespace-pre-wrap font-semibold font-mono">
                                {runResult.stdout}
                              </div>
                            )}

                            {/* Stderr / Errors captured */}
                            {runResult.stderr && (
                              <div className="text-rose-400 whitespace-pre-wrap p-3 bg-rose-500/5 rounded-lg border border-rose-500/10 font-medium font-mono">
                                <span className="font-bold text-rose-500 block mb-1">RuntimeError / CompilerDiagnostics:</span>
                                {runResult.stderr}
                              </div>
                            )}

                            {/* No output message */}
                            {!runResult.stdout && !runResult.stderr && (
                              <div className="text-[#c7c4d8]/40 italic">
                                Process completed with exit code {runResult.exitCode} but generated no console output.
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="h-full flex flex-col items-center justify-center text-[#464555]/60 italic gap-2 text-[11px] py-10">
                            <Terminal className="w-8 h-8 opacity-20 animate-pulse" />
                            <span>No execution runtime logs. Enter parameters above and hit "Run Code".</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

              </div>

              {/* Centered Floating language drawer selector tray */}
              <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 bg-[#2d3449]/95 backdrop-blur-md px-4 py-2 rounded-full border border-[#464555] shadow-[0_12px_24px_-4px_rgba(0,0,0,0.6)]">
                {LANGUAGES.map((lang) => {
                  const isActive = selectedLanguage === lang.id;
                  return (
                    <button
                      key={lang.id}
                      onClick={() => setSelectedLanguage(lang.id)}
                      title={lang.name}
                      className={`px-3 py-1.5 rounded-full text-xs font-mono font-medium transition-all flex items-center gap-1.5 ${
                        isActive
                          ? "bg-[#4f46e5]/20 text-[#c3c0ff] border border-[#c3c0ff]/30 shadow-inner"
                          : "text-[#c7c4d8] hover:text-[#dae2fd] hover:bg-[#222a3d]/40"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-[#4edea3]" : "bg-[#464555]"}`} />
                      <span>{lang.name}</span>
                    </button>
                  );
                })}
              </div>

            </div>
          )}

          {/* ================= HISTORY LEDGER VIEW ================= */}
          {activeTab === "history" && (
            <div className="flex-grow flex flex-col bg-[#131b2e] border border-[#464555] rounded-xl overflow-hidden h-full">
              <div className="px-6 py-4 bg-[#2d3449]/40 border-b border-[#464555] flex justify-between items-center">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#dae2fd]">Historic Optimization Ledger</h2>
                  <p className="text-xs text-[#c7c4d8]">Click on any item to load it into the active editor panel</p>
                </div>
                <span className="text-xs font-mono py-1 px-3 bg-[#060e20] text-[#c3c0ff] border border-[#464555] rounded-full">
                  Total Items: {historyList.length}
                </span>
              </div>

              <div className="flex-grow overflow-y-auto p-6 space-y-4">
                {historyList.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {historyList.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => handleHistoryItemSelect(item)}
                        className="bg-[#060e20] border border-[#464555]/65 p-4 rounded-xl cursor-pointer hover:border-[#c3c0ff] hover:bg-[#131b2e]/30 transition-all flex flex-col group h-[190px]"
                      >
                        <div className="flex justify-between items-start mb-3">
                          <span className="bg-[#4f46e5]/10 text-[#c3c0ff] text-[10px] font-mono px-2.5 py-1 rounded-full border border-[#4f46e5]/30">
                            {item.language}
                          </span>
                          <button
                            onClick={(e) => handleDeleteHistoryItem(item.id, e)}
                            className="text-[#c7c4d8]/40 hover:text-rose-400 p-1 rounded hover:bg-rose-500/10 transition-colors"
                            title="Delete record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="mb-3 flex-grow">
                          <p className="text-[11px] font-mono text-[#c7c4d8]/60 uppercase tracking-widest">Corrections</p>
                          <p className="text-xs text-[#dae2fd] line-clamp-2 mt-1 italic font-sans">
                            {item.summary[0] || "Optimized syntax vulnerability."}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#464555]/30 flex justify-between items-center text-[10px] font-mono text-[#c7c4d8]/50">
                          <span>Chars: {item.originalCode.length}</span>
                          <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-[#464555]/60 gap-3 py-16">
                    <History className="w-12 h-12 opacity-20" />
                    <p className="text-sm italic">You have no historic correction logs active on this profile.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= SETTINGS SCREEN VIEW ================= */}
          {activeTab === "settings" && (
            <div className="flex-grow flex flex-col bg-[#131b2e] border border-[#464555] rounded-xl overflow-hidden h-full max-w-3xl mx-auto w-full">
              <div className="px-6 py-4 bg-[#2d3449]/40 border-b border-[#464555]">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#dae2fd]">Workbench Parameters & Constraints</h2>
                <p className="text-xs text-[#c7c4d8]">Configure code-analyzer execution constraints</p>
              </div>

              <div className="p-6 space-y-6 overflow-y-auto">
                {/* Profile Read Only card */}
                <div className="bg-[#060e20] p-4 rounded-xl border border-[#464555]/40 space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-widest text-[#c3c0ff]">Developer Profile Details</h3>
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-[#c7c4d8]">Workspace Operator</p>
                      <p className="font-semibold text-sm mt-0.5">{profileName}</p>
                    </div>
                    <div>
                      <p className="text-[#c7c4d8]">Associated Email</p>
                      <p className="font-semibold text-sm mt-0.5">{userEmail}</p>
                    </div>
                  </div>
                </div>

                {/* strictness selector */}
                <div className="space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-widest text-[#dae2fd]">Analyzer Strictness Mode</h3>
                  <div className="flex gap-4">
                    <button
                      onClick={() => setSettings({ ...settings, mode: "STRICT" })}
                      className={`flex-1 p-4 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                        settings.mode === "STRICT"
                          ? "border-[#c3c0ff] bg-[#4f46e5]/10 shadow-[0_0_12px_rgba(79,70,229,0.15)]"
                          : "border-[#464555] bg-[#060e20] hover:bg-[#222a3d]/20"
                      }`}
                    >
                      <span className="text-xs font-bold text-[#dae2fd]">STRICT MODE (Low Temperature)</span>
                      <span className="text-[11px] text-[#c7c4d8]">
                        Prioritizes mathematical stability, extreme safety boundaries, and removes dynamic runtime hacks. Recommended for critical backend systems.
                      </span>
                    </button>

                    <button
                      onClick={() => setSettings({ ...settings, mode: "CREATIVE" })}
                      className={`flex-1 p-4 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                        settings.mode === "CREATIVE"
                          ? "border-[#c3c0ff] bg-[#4f46e5]/10 shadow-[0_0_12px_rgba(79,70,229,0.15)]"
                          : "border-[#464555] bg-[#060e20] hover:bg-[#222a3d]/20"
                      }`}
                    >
                      <span className="text-xs font-bold text-[#dae2fd]">CREATIVE MODE (Higher Temperature)</span>
                      <span className="text-[11px] text-[#c7c4d8]">
                        Attempts innovative approaches, patterns, modern syntactic sugar, and highly readable inline JSDocs documentation.
                      </span>
                    </button>
                  </div>
                </div>

                {/* custom injection prompts */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-mono uppercase tracking-widest text-[#dae2fd]" htmlFor="custom-rules">
                      Custom AI Inject Rules
                    </label>
                    <span className="text-[10px] text-[#c7c4d8]/50 italic">Appends instruction logic directly to Gemini API</span>
                  </div>
                  <textarea
                    id="custom-rules"
                    value={settings.customPrompt}
                    onChange={(e) => setSettings({ ...settings, customPrompt: e.target.value })}
                    placeholder="e.g. 'Use strictly ESM modules', 'Ensure all outputs follow clean architectural patterns', 'No loops - use descriptive helper parameters'"
                    className="w-full h-24 bg-[#060e20] border border-[#464555] rounded-xl p-3 text-xs text-[#dae2fd] placeholder-[#464555] font-mono focus:outline-none focus:border-[#c3c0ff] focus:ring-1 focus:ring-[#c3c0ff]/20 resize-none font-medium leading-relaxed"
                  />
                </div>

                {/* Environment configurations instructions */}
                <div className="p-4 bg-[#171f33] rounded-xl border border-[#464555]/30 space-y-2">
                  <h4 className="text-xs font-bold text-[#dae2fd] flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-indigo-400" />
                    How to configure your API Secrets?
                  </h4>
                  <p className="text-xs text-[#c7c4d8] leading-relaxed font-sans">
                    All processing requests proxy through Express backend, fully preserving the security of your API assets. 
                    Configure the <code className="font-mono text-[#c3c0ff]">GEMINI_API_KEY</code> variable value inside the 
                    <strong className="text-[#dad7ff]"> Settings &gt; Secrets</strong> tab of the Google AI Studio developer workbench UI.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ================= HELP & EDUCATION KNOWLEDGE SCREEN VIEW ================= */}
          {activeTab === "help" && (
            <div className="flex-grow flex flex-col bg-[#131b2e] border border-[#464555] rounded-xl overflow-hidden h-full max-w-4xl mx-auto w-full">
              <div className="px-6 py-4 bg-[#2d3449]/40 border-b border-[#464555]">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#dae2fd]">Aide Technical Documentation</h2>
                <p className="text-xs text-[#c7c4d8]">Understand vulnerable constructs analyzed directly by the engine</p>
              </div>

              <div className="p-6 space-y-6 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* Category 1: SQL Injection */}
                  <div className="bg-[#060e20] p-5 rounded-xl border border-[#464555]/40 space-y-3">
                    <div className="flex items-center gap-2 text-[#ffb2b7]">
                      <ShieldAlert className="w-5 h-5 shrink-0" />
                      <h3 className="text-xs font-mono uppercase tracking-widest font-bold">SQL Injection (SQLi)</h3>
                    </div>
                    <p className="text-xs text-[#c7c4d8] leading-relaxed">
                      Occurs when dynamic inputs from unchecked variables build SQL strings. Malicious actors inject SQL queries in fields executing arbitrary commands.
                    </p>
                    <div className="p-2 bg-[#131b2e] rounded border border-rose-500/10 font-mono text-[10px] text-rose-300">
                      Vulnerable: `SELECT * FROM tbl WHERE key = ` + input;
                    </div>
                    <div className="p-2 bg-[#131b2e] rounded border border-[#4edea3]/10 font-mono text-[10px] text-[#4edea3]">
                      Safe: Prepare statement placeholders safely.
                    </div>
                  </div>

                  {/* Category 2: Dynamic Execution */}
                  <div className="bg-[#060e20] p-5 rounded-xl border border-[#464555]/40 space-y-3">
                    <div className="flex items-center gap-2 text-[#ffb2b7]">
                      <ShieldAlert className="w-5 h-5 shrink-0" />
                      <h3 className="text-xs font-mono uppercase tracking-widest font-bold">Dynamic Eval Executions</h3>
                    </div>
                    <p className="text-xs text-[#c7c4d8] leading-relaxed">
                      Using the javascript <code className="font-mono text-[#c3c0ff]">eval()</code> construct evaluates arbitrary strings to instructions. If input is dirty, users can trigger memory leaks, deletions or bypass permissions.
                    </p>
                    <div className="p-2 bg-[#131b2e] rounded border border-rose-500/10 font-mono text-[10px] text-rose-300">
                      Vulnerable: eval("window.location = " + payload);
                    </div>
                    <div className="p-2 bg-[#131b2e] rounded border border-[#4edea3]/10 font-mono text-[10px] text-[#4edea3]">
                      Safe: Resolve parser objects using static map/lists.
                    </div>
                  </div>

                  {/* Category 3: Logical Recursion */}
                  <div className="bg-[#060e20] p-5 rounded-xl border border-[#464555]/40 space-y-3">
                    <div className="flex items-center gap-2 text-[#c3c0ff]">
                      <Gauge className="w-5 h-5 shrink-0" />
                      <h3 className="text-xs font-mono uppercase tracking-widest font-bold">Logical Recursion Overflow</h3>
                    </div>
                    <p className="text-xs text-[#c7c4d8] leading-relaxed">
                      Standard recursive programs stack function frames iteratively. On substantial entries, standard stack limitations are bypassed, resulting in fatal crashes.
                    </p>
                    <div className="p-3 bg-[#131b2e] rounded border border-[#464555]/30 font-mono text-[10px] text-[#c7c4d8]/70 leading-relaxed">
                      * Correction Rule: Re-architect deep loops using iterative indices tracking variables dynamically.
                    </div>
                  </div>

                  {/* Category 4: Memory Borrow Checker */}
                  <div className="bg-[#060e20] p-5 rounded-xl border border-[#464555]/40 space-y-3">
                    <div className="flex items-center gap-2 text-[#c3c0ff]">
                      <Compass className="w-5 h-5 shrink-0" />
                      <h3 className="text-xs font-mono uppercase tracking-widest font-bold">Rust Borrow Checker compliance</h3>
                    </div>
                    <p className="text-xs text-[#c7c4d8] leading-relaxed">
                      Ensures memory thread safety compiling without garbage collectors. Tries to prevent referencing freed addresses, writing blocks to simultanious immutable memory.
                    </p>
                    <div className="p-3 bg-[#131b2e] rounded border border-[#464555]/30 font-mono text-[10px] text-[#c7c4d8]/70 leading-relaxed">
                      * Correction Rule: Explicitly clone or reference variables safely, or scope borrow lives inside brackets.
                    </div>
                  </div>

                </div>
              </div>
            </div>
          )}

        </section>

      </main>
    </div>
  );
}
