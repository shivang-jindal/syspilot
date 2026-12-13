use serde::ser::SerializeStruct;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{0}")]
    Unsupported(String),
    #[error("Permission denied: {0}")]
    Permission(String),
    #[error("Invalid argument: {0}")]
    InvalidArgument(String),
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Serialization error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Database error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("{0}")]
    Other(String),
}

impl AppError {
    fn kind(&self) -> &'static str {
        match self {
            AppError::Unsupported(_) => "unsupported",
            AppError::Permission(_) => "permission",
            AppError::InvalidArgument(_) => "invalid_argument",
            AppError::Io(_) => "io",
            AppError::Json(_) => "serialization",
            AppError::Db(_) => "database",
            AppError::Other(_) => "other",
        }
    }
}

// Tauri 2 command errors must be serializable so the frontend receives a
// structured, descriptive error instead of an opaque failure.
impl serde::Serialize for AppError {
    fn serialize<S: serde::Serializer>(
        &self,
        serializer: S,
    ) -> std::result::Result<S::Ok, S::Error> {
        let mut s = serializer.serialize_struct("AppError", 3)?;
        s.serialize_field("kind", self.kind())?;
        s.serialize_field("message", &self.to_string())?;
        s.serialize_field(
            "requiresElevation",
            &matches!(self, AppError::Permission(_)),
        )?;
        s.end()
    }
}

pub type Result<T> = std::result::Result<T, AppError>;
