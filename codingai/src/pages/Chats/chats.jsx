import React, { useState, useRef, useEffect } from "react";
import {
  ArrowUp,
  Paperclip,
  Plus,
  X,
  Loader2,
  ChevronDown,
  Download,
  Terminal,
  Globe,
} from "lucide-react";

export default function LovableUI() {
  const [message, setMessage] = useState("");
  const [file, setFile] = useState(null);
  const [category, setCategory] = useState("Backend");
  const [archType, setArchType] = useState("Monolith");
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showArchDropdown, setShowArchDropdown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState("");
  const [downloadUrl, setDownloadUrl] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  const categories = ["Backend", "Frontend", "Integration"];
  const architectures = ["Monolith", "Microservices"];

  const handleFileAttach = (e) => {
    const selected = e.target.files?.[0] || null;
    if (selected) setFile(selected);
  };

  const handleAttachClick = () => fileInputRef.current?.click();

  const handleRemoveFile = () => {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleInputChange = (e) => setMessage(e.target.value);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        180
      )}px`;
    }
  }, [message]);

  const handleSend = async () => {
    if (message.trim() === "" && !file && category !== "Integration") return;
    if (category === "Integration" && !file) {
      alert("Please attach a frontend ZIP file for integration mode.");
      return;
    }

    setLoading(true);
    setLogs("");
    setDownloadUrl(null);
    setPreviewUrl(null);

    try {
      const formData = new FormData();
      formData.append("specs", message);

      const mode =
        category === "Backend"
          ? "backend"
          : category === "Frontend"
          ? "frontend"
          : "integration";
      formData.append("mode", mode);
      formData.append("arch_type", archType);
      if (file) formData.append("file", file);

      const response = await fetch("http://localhost:4000/api/codecraft/stream", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("Server error");

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error("Streaming not supported");

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        setLogs((prev) => prev + chunk);

     
        if (chunk.includes("__ZIP_LINK__")) {
          const regex = /__ZIP_LINK__\s*(\{.*?\})/gs;
          const matches = [...chunk.matchAll(regex)];
          for (const match of matches) {
            try {
              const data = JSON.parse(match[1]);
              if (data.download_url) {
                setDownloadUrl(data.download_url);
                setLogs((prev) => prev + `\n ZIP ready for download!\n`);
              }
              if (data.preview_url) {
                setPreviewUrl(data.preview_url);
                setLogs((prev) => prev + `\n Live Preview available!\n`);
              }
            } catch (err) {
              console.error("Parse error:", err);
            }
          }
        }
      }
    } catch (err) {
      console.error(" Error:", err);
      setLogs(` Error generating project: ${err.message}`);
    } finally {
      setLoading(false);
      setMessage("");
      setFile(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-b from-blue-50 via-white to-gray-50 text-center px-4 sm:px-8">
      <div className="flex items-center gap-2 bg-white/60 px-5 py-2 rounded-full shadow-sm mb-5 backdrop-blur-md border border-white/30">
        <span className="text-sm font-semibold text-gray-700">New</span>
        <span className="text-sm text-gray-500">CodeCrafter in action →</span>
      </div>

      <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold text-gray-800 mb-6 leading-tight">
        What's stopping you?
      </h1>

      {/* Input Panel */}
      <div className="flex flex-wrap sm:flex-nowrap items-end bg-white/80 shadow-2xl rounded-3xl px-4 sm:px-6 py-3 sm:py-4 w-full max-w-3xl backdrop-blur-xl border border-white/40 transition-all hover:scale-[1.01]">
        <button className="p-2 hover:bg-gray-200 rounded-full transition cursor-pointer mb-2 sm:mb-0">
          <Plus className="w-5 h-5 text-gray-500" />
        </button>

        {/* Category Dropdown */}
        <div className="relative mb-2 sm:mb-0 mr-2">
          <button
            onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
            className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm sm:text-base font-medium px-3 py-2 rounded-full border border-gray-200 shadow-sm transition"
          >
            {category}
            <ChevronDown className="w-4 h-4 text-gray-500" />
          </button>

          {showCategoryDropdown && (
            <div className="absolute z-10 mt-2 w-36 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden text-left">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setCategory(cat);
                    setShowCategoryDropdown(false);
                  }}
                  className={`block w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition ${
                    cat === category ? "bg-gray-50 font-semibold" : ""
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Architecture Dropdown */}
        {(category === "Backend" || category === "Integration") && (
          <div className="relative mb-2 sm:mb-0 mr-2">
            <button
              onClick={() => setShowArchDropdown(!showArchDropdown)}
              className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm sm:text-base font-medium px-3 py-2 rounded-full border border-gray-200 shadow-sm transition"
            >
              {archType}
              <ChevronDown className="w-4 h-4 text-gray-500" />
            </button>

            {showArchDropdown && (
              <div className="absolute z-10 mt-2 w-40 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden text-left">
                {architectures.map((arch) => (
                  <button
                    key={arch}
                    onClick={() => {
                      setArchType(arch);
                      setShowArchDropdown(false);
                    }}
                    className={`block w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition ${
                      arch === archType ? "bg-gray-50 font-semibold" : ""
                    }`}
                  >
                    {arch}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Textarea */}
        <div className="flex flex-col flex-1 relative px-3 overflow-hidden">
          {file && (
            <div className="relative flex items-center bg-gradient-to-r from-purple-100 to-pink-100 text-gray-700 text-sm rounded-md px-3 py-1 mb-2 w-fit shadow-sm border border-gray-200">
              <Paperclip className="w-4 h-4 mr-2 text-gray-500" />
              <span className="truncate max-w-40 sm:max-w-[200px]">{file.name}</span>
              <button onClick={handleRemoveFile} className="ml-2 hover:text-red-500 transition">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={message}
            onChange={handleInputChange}
            placeholder={`Ask AI to create a ${category.toLowerCase()} for my...`}
            rows={1}
            className="resize-none text-gray-700 text-base sm:text-lg focus:outline-none placeholder-gray-400 bg-transparent overflow-y-auto max-h-[180px] scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent"
            style={{
              minHeight: "40px",
              lineHeight: "1.6",
              transition: "height 0.15s ease-out",
            }}
          />
        </div>

        {/* File + Send */}
        <div className="hidden sm:flex items-center gap-2 mr-2">
          <button
            onClick={handleAttachClick}
            className="p-2 hover:bg-gray-200 rounded-full transition cursor-pointer"
            title="Attach File"
          >
            <Paperclip className="w-5 h-5 text-gray-500" />
          </button>
          <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileAttach} />
        </div>

        <button
          onClick={handleSend}
          disabled={loading || (!message.trim() && !file)}
          className="p-3 bg-gray-800 hover:bg-gray-900 rounded-full text-white transition cursor-pointer shadow-md disabled:opacity-50 flex items-center justify-center"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowUp className="w-5 h-5" />}
        </button>
      </div>

      {/* Logs */}
      {logs && (
        <div className="w-full max-w-5xl mt-10 bg-gray-900 text-green-300 font-mono text-left rounded-2xl shadow-xl overflow-y-auto p-4 border border-gray-700 max-h-[400px] whitespace-pre-wrap">
          <div className="flex items-center mb-2 text-sm text-gray-400">
            <Terminal className="w-4 h-4 mr-2" />
            Live Build Log
          </div>
          <div>{logs}</div>

          {/* Inline Download Button */}
          {downloadUrl && (
            <div className="mt-6 flex justify-center">
              <a
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-3 rounded-full shadow-md hover:bg-blue-700 transition"
              >
                <Download className="w-5 h-5" />
                Download Generated ZIP
              </a>
            </div>
          )}
        </div>
      )}

    
      {previewUrl && (
        <div className="mt-10 flex flex-col items-center w-full">
          <h2 className="text-xl font-bold text-gray-700 mb-2 flex items-center gap-2">
            <Globe className="w-5 h-5 text-blue-600" /> Live Preview
          </h2>
          <iframe
            src={previewUrl}
            title="Generated Preview"
            className="w-full max-w-5xl h-[600px] border rounded-2xl shadow-lg bg-white"
          />
        </div>
      )}
    </div>
  );
}
