import express from "express";
import multer from "multer";
import cors from "cors";
import axios from "axios";
import FormData from "form-data";

const app = express();
const upload = multer(); 
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


const FASTAPI_URL = "http://127.0.0.1:8000";

app.post("/api/codecraft/stream", upload.single("file"), async (req, res) => {
  try {
    const { specs, mode, arch_type } = req.body;

   
    const formData = new FormData();
    formData.append("specs", specs || "");
    formData.append("mode", mode || "backend");
    formData.append("arch_type", arch_type || "Monolith");
    if (req.file)
      formData.append("file", req.file.buffer, {
        filename: req.file.originalname || "upload.zip",
      });

    
    const response = await axios.post(
      `${FASTAPI_URL}/api/generate/stream`,
      formData,
      {
        responseType: "stream",
        headers: formData.getHeaders(),
      }
    );

    
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    response.data.pipe(res);

    response.data.on("end", () => {
      console.log(" Stream finished successfully.");
      res.end();
    });

    response.data.on("error", (err) => {
      console.error(" Stream error:", err.message);
      if (!res.headersSent) {
        res.status(500).json({ error: "Upstream stream error" });
      } else res.end();
    });
  } catch (err) {
    console.error(" Proxy error:", err.message);
    if (!res.headersSent)
      res.status(500).json({ error: "Proxy stream failed" });
    else res.end();
  }
});

app.listen(4000, () =>
  console.log(" Node proxy running at http://localhost:4000")
);
