import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./Home";
import Article from "./Article.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/article/:slug" element={<Article />} />
      </Routes>
    </BrowserRouter>
  );
}