export const notFound = (req, res) => res.status(404).json({ message: "Route not found" });

export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 600 ? err.status : 500;
  console.error("Request failed", { method: req.method, status, code: err.code ?? err.name });
  res.status(status).json({ message: status === 400 ? "Invalid request" : status === 413 ? "Request too large" : "Server error" });
};
