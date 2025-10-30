import { useState, useEffect } from "react";
import "@/App.css";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Upload, Link as LinkIcon, FileText, Trash2, Loader2, CheckCircle2, AlertCircle, AlertTriangle } from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [resumeText, setResumeText] = useState("");
  const [jobUrl, setJobUrl] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [jobs, setJobs] = useState([]);
  const [hasResume, setHasResume] = useState(false);
  const [loading, setLoading] = useState(false);

  // Fetch jobs periodically
  useEffect(() => {
    const interval = setInterval(fetchJobs, 2000);
    checkResume();
    return () => clearInterval(interval);
  }, []);

  const checkResume = async () => {
    try {
      await axios.get(`${API}/resume`);
      setHasResume(true);
    } catch (error) {
      setHasResume(false);
    }
  };

  const fetchJobs = async () => {
    try {
      const response = await axios.get(`${API}/jobs`);
      setJobs(response.data);
    } catch (error) {
      console.error("Failed to fetch jobs", error);
    }
  };

  const handleResumeTextSubmit = async () => {
    if (!resumeText.trim()) {
      toast.error("Please enter your resume text");
      return;
    }
    setLoading(true);
    try {
      await axios.post(`${API}/resume/text`, { text: resumeText });
      toast.success("Resume saved successfully!");
      setHasResume(true);
      setResumeText("");
    } catch (error) {
      toast.error("Failed to save resume");
    } finally {
      setLoading(false);
    }
  };

  const handleResumeUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      await axios.post(`${API}/resume/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Resume uploaded successfully!");
      setHasResume(true);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to upload resume");
    } finally {
      setLoading(false);
    }
  };

  const handleAddJob = async () => {
    if (!jobUrl.trim()) {
      toast.error("Please enter a job URL");
      return;
    }

    if (!hasResume) {
      toast.error("Please upload your resume first");
      return;
    }

    setLoading(true);
    try {
      await axios.post(`${API}/jobs/add`, {
        url: jobUrl,
        title: jobTitle || null,
      });
      toast.success("Job added! Analyzing...");
      setJobUrl("");
      setJobTitle("");
      fetchJobs();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to add job");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteJob = async (jobId) => {
    try {
      await axios.delete(`${API}/jobs/${jobId}`);
      toast.success("Job deleted");
      fetchJobs();
    } catch (error) {
      toast.error("Failed to delete job");
    }
  };

  const getCategoryConfig = (category) => {
    switch (category) {
      case "good_fit":
        return {
          title: "Good Fit",
          icon: CheckCircle2,
          color: "text-emerald-600",
          bg: "bg-emerald-50 border-emerald-200",
        };
      case "minor_tweak":
        return {
          title: "Minor Tweaks Needed",
          icon: AlertTriangle,
          color: "text-amber-600",
          bg: "bg-amber-50 border-amber-200",
        };
      case "major_revamp":
        return {
          title: "Major Revamp Required",
          icon: AlertCircle,
          color: "text-rose-600",
          bg: "bg-rose-50 border-rose-200",
        };
      default:
        return {
          title: "Analyzing...",
          icon: Loader2,
          color: "text-slate-500",
          bg: "bg-slate-50 border-slate-200",
        };
    }
  };

  const groupedJobs = {
    good_fit: jobs.filter((j) => j.category === "good_fit"),
    minor_tweak: jobs.filter((j) => j.category === "minor_tweak"),
    major_revamp: jobs.filter((j) => j.category === "major_revamp"),
    pending: jobs.filter((j) => j.category === "pending"),
  };

  return (
    <div className="app-container" data-testid="app-container">
      <div className="content-wrapper">
        {/* Header */}
        <header className="header" data-testid="app-header">
          <div className="header-content">
            <div className="header-title-section">
              <FileText className="header-icon" />
              <h1 className="header-title" data-testid="app-title">Job Resume Analyzer</h1>
            </div>
            <p className="header-subtitle" data-testid="app-subtitle">
              Analyze job openings against your resume and get instant feedback
            </p>
          </div>
        </header>

        {/* Main Content */}
        <main className="main-content">
          {/* Resume Section */}
          <Card className="resume-card" data-testid="resume-section">
            <CardHeader>
              <CardTitle className="card-title" data-testid="resume-card-title">Your Resume</CardTitle>
              <CardDescription data-testid="resume-card-description">
                {hasResume
                  ? "✓ Resume loaded. You can update it anytime."
                  : "Upload your resume or paste the text to get started"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="paste" className="resume-tabs">
                <TabsList className="tabs-list" data-testid="resume-tabs-list">
                  <TabsTrigger value="paste" data-testid="paste-tab">Paste Text</TabsTrigger>
                  <TabsTrigger value="upload" data-testid="upload-tab">Upload File</TabsTrigger>
                </TabsList>

                <TabsContent value="paste" className="tab-content" data-testid="paste-tab-content">
                  <Textarea
                    placeholder="Paste your resume here..."
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    className="resume-textarea"
                    rows={8}
                    data-testid="resume-textarea"
                  />
                  <Button
                    onClick={handleResumeTextSubmit}
                    disabled={loading}
                    className="submit-button"
                    data-testid="save-resume-text-button"
                  >
                    {loading ? (
                      <Loader2 className="icon-spin" />
                    ) : (
                      <FileText className="button-icon" />
                    )}
                    Save Resume
                  </Button>
                </TabsContent>

                <TabsContent value="upload" className="tab-content" data-testid="upload-tab-content">
                  <div className="upload-section">
                    <label htmlFor="resume-upload" className="upload-label" data-testid="upload-label">
                      <Upload className="upload-icon" />
                      <span className="upload-text">Click to upload PDF or TXT file</span>
                      <input
                        id="resume-upload"
                        type="file"
                        accept=".pdf,.txt"
                        onChange={handleResumeUpload}
                        className="file-input"
                        data-testid="resume-file-input"
                      />
                    </label>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Add Job Section */}
          <Card className="job-input-card" data-testid="add-job-section">
            <CardHeader>
              <CardTitle className="card-title" data-testid="add-job-title">Add Job Opening</CardTitle>
              <CardDescription data-testid="add-job-description">
                Paste the job link and get AI-powered analysis
              </CardDescription>
            </CardHeader>
            <CardContent className="job-input-content">
              <div className="input-group">
                <Input
                  placeholder="Job URL (e.g., LinkedIn, Indeed link)"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  className="job-input"
                  data-testid="job-url-input"
                />
                <Input
                  placeholder="Job Title (optional)"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="job-input"
                  data-testid="job-title-input"
                />
              </div>
              <Button
                onClick={handleAddJob}
                disabled={loading || !hasResume}
                className="add-job-button"
                data-testid="add-job-button"
              >
                {loading ? (
                  <Loader2 className="icon-spin" />
                ) : (
                  <LinkIcon className="button-icon" />
                )}
                Add Job
              </Button>
            </CardContent>
          </Card>

          {/* Job Categories */}
          <div className="jobs-grid" data-testid="jobs-grid">
            {["good_fit", "minor_tweak", "major_revamp"].map((category) => {
              const config = getCategoryConfig(category);
              const categoryJobs = groupedJobs[category];
              const Icon = config.icon;

              return (
                <Card key={category} className="category-card" data-testid={`category-${category}`}>
                  <CardHeader className="category-header">
                    <div className="category-title-wrapper">
                      <Icon className={`category-icon ${config.color}`} />
                      <CardTitle className="category-title" data-testid={`category-${category}-title`}>{config.title}</CardTitle>
                    </div>
                    <CardDescription data-testid={`category-${category}-count`}>
                      {categoryJobs.length} {categoryJobs.length === 1 ? "job" : "jobs"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="category-content">
                    {categoryJobs.length === 0 ? (
                      <p className="empty-state" data-testid={`category-${category}-empty`}>No jobs yet</p>
                    ) : (
                      <div className="jobs-list">
                        {categoryJobs.map((job) => (
                          <div
                            key={job.id}
                            className={`job-card ${config.bg}`}
                            data-testid={`job-${job.id}`}
                          >
                            <div className="job-header">
                              <a
                                href={job.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="job-title"
                                data-testid={`job-${job.id}-link`}
                              >
                                {job.title || "Job Opening"}
                              </a>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDeleteJob(job.id)}
                                className="delete-button"
                                data-testid={`delete-job-${job.id}`}
                              >
                                <Trash2 className="delete-icon" />
                              </Button>
                            </div>
                            <p className="job-analysis" data-testid={`job-${job.id}-analysis`}>
                              {job.analysis}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Pending Jobs */}
          {groupedJobs.pending.length > 0 && (
            <Card className="pending-card" data-testid="pending-jobs-section">
              <CardHeader>
                <CardTitle className="pending-title" data-testid="pending-jobs-title">
                  <Loader2 className="icon-spin pending-icon" />
                  Analyzing Jobs...
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="pending-list">
                  {groupedJobs.pending.map((job) => (
                    <div key={job.id} className="pending-item" data-testid={`pending-job-${job.id}`}>
                      <span data-testid={`pending-job-${job.id}-title`}>{job.title || job.url}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;