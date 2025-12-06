from langchain_ollama import OllamaLLM

def stream_from_llm(prompt_text: str):
    llm = OllamaLLM(model="qwen2.5-coder:7b", base_url="http://localhost:11434")
    return llm.stream(prompt_text)
