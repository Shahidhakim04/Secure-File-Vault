'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { FileEncryption } from '@/lib/encryption';
import { Upload, Download, Trash2, Loader, Lock, Key, Copy, Check, Shield, RefreshCw, FileText, HardDrive, AlertTriangle } from 'lucide-react';

interface FileItem {
  name: string;
  id: string;
  created_at: string;
  metadata?: {
    size?: number;
  };
}

export default function Home() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [modalMode, setModalMode] = useState<'upload' | 'download'>('upload');
  const [password, setPassword] = useState('');
  const [downloadFileName, setDownloadFileName] = useState('');
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [copied, setCopied] = useState(false);
  const [deleteFileName, setDeleteFileName] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [fileCount, setFileCount] = useState(0);
  const [totalSize, setTotalSize] = useState(0);

  // Fetch files from Supabase
  const fetchFiles = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase.storage.from('uploads').list();

      if (error) throw error;

      // Filter out .emptyFolderPlaceholder and any system files
      const fileList = (data || [])
        .filter(file => !file.name.startsWith('.') && file.name !== '.emptyFolderPlaceholder')
        .map(file => ({
          name: file.name,
          id: file.name,
          created_at: file.created_at,
          metadata: file.metadata
        }));

      setFiles(fileList);
      setFileCount(fileList.length);
      
      // Calculate total size
      const total = fileList.reduce((acc, file) => acc + (file.metadata?.size || 0), 0);
      setTotalSize(total);
    } catch (error) {
      console.error('Error fetching files:', error);
      alert('Failed to fetch files');
    } finally {
      setLoading(false);
    }
  };

  // Copy password to clipboard
  const copyPassword = (textToCopy: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      const textArea = document.createElement('textarea');
      textArea.value = textToCopy;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.error('Failed to copy:', err);
        alert('Failed to copy password. Please copy it manually.');
      }
      document.body.removeChild(textArea);
    }
  };

  // Handle file selection and auto-generate password
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      setUploading(true);

      // Auto-generate strong password
      const autoPassword = FileEncryption.generateSecurePassword(32);
      setGeneratedPassword(autoPassword);

      console.log('Starting encryption for:', file.name);
      
      // Encrypt file
      const encryptedBlob = await FileEncryption.encryptFile(file, autoPassword);
      console.log('File encrypted, size:', encryptedBlob.size);
      
      const fileName = `${Date.now()}-${file.name}.encrypted`;
      console.log('Uploading as:', fileName);

      // Upload encrypted file
      const { error } = await supabase.storage
        .from('uploads')
        .upload(fileName, encryptedBlob, {
          contentType: 'application/octet-stream'
        });

      if (error) {
        console.error('Upload error:', error);
        throw error;
      }

      console.log('Upload successful!');
      
      // Show password modal with generated password
      setShowPasswordModal(true);
      setModalMode('upload');
      fetchFiles();
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('Failed to upload file: ' + (error as Error).message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  // Initiate download
  const initiateDownload = (fileName: string) => {
    setDownloadFileName(fileName);
    setModalMode('download');
    setPassword('');
    setShowPasswordModal(true);
  };

  // Download and decrypt file
  const handleEncryptedDownload = async () => {
    if (!password || !downloadFileName) {
      alert('Please provide a password');
      return;
    }

    try {
      setDownloadingFile(downloadFileName);
      setShowPasswordModal(false);

      // Download encrypted file
      const { data, error } = await supabase.storage
        .from('uploads')
        .download(downloadFileName);

      if (error) throw error;

      // Decrypt file
      const decryptedBlob = await FileEncryption.decryptFile(
        data,
        password,
        downloadFileName
      );

      // Remove timestamp and .encrypted extension from filename
      const originalName = downloadFileName
        .replace(/^\d+-/, '')
        .replace('.encrypted', '');

      // Download decrypted file
      const url = URL.createObjectURL(decryptedBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = originalName;
      link.click();
      URL.revokeObjectURL(url);

      setPassword('');
    } catch (error) {
      console.error('Error downloading file:', error);
      alert('Failed to decrypt file. Wrong password or corrupted file.');
    } finally {
      setDownloadingFile(null);
    }
  };

  // Initiate delete with password verification
  const initiateDelete = (fileName: string) => {
    setDeleteFileName(fileName);
    setDeletePassword('');
    setShowDeleteModal(true);
  };

  // Delete file with password verification
  const handleSecureDelete = async () => {
    if (!deletePassword || !deleteFileName) {
      alert('Please provide a password');
      return;
    }

    try {
      setDeleting(true);
      setShowDeleteModal(false);

      console.log('Verifying password for:', deleteFileName);

      // Download and try to decrypt to verify password
      const { data, error } = await supabase.storage
        .from('uploads')
        .download(deleteFileName);

      if (error) throw error;

      // Try to decrypt with provided password (this verifies the password)
      await FileEncryption.decryptFile(data, deletePassword, deleteFileName);
      
      console.log('Password verified, deleting file...');

      // If decryption succeeds, password is correct - proceed with deletion
      const { error: deleteError } = await supabase.storage
        .from('uploads')
        .remove([deleteFileName]);

      if (deleteError) throw deleteError;

      console.log('File deleted successfully');
      alert('File deleted successfully!');
      fetchFiles();
      setDeletePassword('');
      setDeleteFileName('');
    } catch (error) {
      console.error('Error deleting file:', error);
      const errorMessage = (error as Error).message;
      if (errorMessage.includes('decrypt') || errorMessage.includes('password')) {
        alert('Incorrect password. File not deleted.');
      } else {
        alert('Failed to delete file: ' + errorMessage);
      }
    } finally {
      setDeleting(false);
    }
  };

  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  useEffect(() => {
    fetchFiles();
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-slate-900 to-black p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-3 mb-2">
            <Shield className="w-10 h-10 text-cyan-400" />
            <h1 className="text-4xl font-bold text-white">Secure File Vault</h1>
          </div>
          <p className="text-gray-400">Military-grade AES-256 encryption with auto-generated passwords</p>
          <div className="mt-4 inline-flex items-center gap-2 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 px-4 py-2 rounded-full text-sm">
            <Lock className="w-4 h-4" />
            <span>End-to-end encrypted • Zero-knowledge architecture</span>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 rounded-lg shadow-xl p-6 hover:shadow-2xl hover:border-cyan-500/50 transition-all">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400 mb-1">Total Files</p>
                <p className="text-3xl font-bold text-cyan-400">{fileCount}</p>
              </div>
              <FileText className="w-12 h-12 text-cyan-500/20" />
            </div>
          </div>
          
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 rounded-lg shadow-xl p-6 hover:shadow-2xl hover:border-purple-500/50 transition-all">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400 mb-1">Storage Used</p>
                <p className="text-3xl font-bold text-purple-400">{formatFileSize(totalSize)}</p>
              </div>
              <HardDrive className="w-12 h-12 text-purple-500/20" />
            </div>
          </div>
          
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 rounded-lg shadow-xl p-6 hover:shadow-2xl hover:border-green-500/50 transition-all">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400 mb-1">Encryption</p>
                <p className="text-2xl font-bold text-green-400">AES-256</p>
              </div>
              <Shield className="w-12 h-12 text-green-500/20" />
            </div>
          </div>
        </div>

        {/* Upload Section */}
        <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 rounded-lg shadow-xl p-8 mb-8">
          <label htmlFor="file-upload" className="block">
            <div className="border-2 border-dashed border-cyan-500/30 rounded-lg p-8 text-center cursor-pointer hover:border-cyan-500 hover:bg-slate-800/50 transition-all">
              <Upload className="w-12 h-12 text-cyan-400 mx-auto mb-4" />
              <p className="text-lg font-semibold text-white mb-2">
                {uploading ? 'Encrypting and uploading...' : 'Click to upload or drag and drop'}
              </p>
              <p className="text-sm text-gray-400">Auto-encrypted with randomly generated password</p>
            </div>
          </label>
          <input
            id="file-upload"
            type="file"
            onChange={handleFileSelect}
            disabled={uploading}
            className="hidden"
          />
        </div>

        {/* Files List Section */}
        <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 rounded-lg shadow-xl p-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white">Encrypted Files</h2>
            <button
              onClick={() => fetchFiles()}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 rounded-lg hover:bg-cyan-500/20 transition disabled:opacity-50"
              title="Refresh files"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="text-sm font-medium">Refresh</span>
            </button>
          </div>

          {loading ? (
            <div className="text-center py-12">
              <Loader className="w-8 h-8 text-cyan-400 animate-spin mx-auto" />
              <p className="text-gray-400 mt-2">Loading files...</p>
            </div>
          ) : files.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="w-16 h-16 text-gray-600 mx-auto mb-4" />
              <p className="text-gray-400 text-lg">No files uploaded yet. Upload your first file!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {files.map(file => (
                <div
                  key={file.id}
                  className="flex items-center justify-between p-4 bg-slate-700/30 border border-slate-600/50 rounded-lg hover:bg-slate-700/50 hover:border-cyan-500/50 transition-all group"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <div className="p-2 bg-green-500/10 border border-green-500/30 rounded-lg">
                      <Lock className="w-5 h-5 text-green-400 flex-shrink-0" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white truncate">
                        {file.name.replace(/^\d+-/, '').replace('.encrypted', '')}
                      </p>
                      <div className="flex items-center gap-3 text-sm text-gray-400">
                        <span>{new Date(file.created_at).toLocaleDateString()}</span>
                        <span>•</span>
                        <span>{formatFileSize(file.metadata?.size || 0)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 ml-4">
                    <button
                      onClick={() => initiateDownload(file.name)}
                      disabled={downloadingFile === file.name}
                      className="p-3 text-blue-400 hover:bg-blue-500/10 border border-transparent hover:border-blue-500/30 rounded-lg transition disabled:opacity-50 hover:scale-110 transform"
                      title="Download & Decrypt"
                    >
                      {downloadingFile === file.name ? (
                        <Loader className="w-5 h-5 animate-spin" />
                      ) : (
                        <Download className="w-5 h-5" />
                      )}
                    </button>
                    <button
                      onClick={() => initiateDelete(file.name)}
                      disabled={deleting}
                      className="p-3 text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/30 rounded-lg transition disabled:opacity-50 hover:scale-110 transform"
                      title="Delete"
                    >
                      {deleting && deleteFileName === file.name ? (
                        <Loader className="w-5 h-5 animate-spin" />
                      ) : (
                        <Trash2 className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Password Display Modal (After Upload) */}
      {showPasswordModal && modalMode === 'upload' && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-cyan-500/30 rounded-lg max-w-md w-full p-6 shadow-2xl animate-scale-in">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-green-500/10 rounded-lg">
                <Check className="w-6 h-6 text-green-400" />
              </div>
              <h3 className="text-xl font-bold text-white">File Encrypted Successfully!</h3>
            </div>
            
            <div className="mb-4">
              <p className="text-sm text-gray-400 mb-3">
                Your file has been encrypted with a randomly generated secure password. Save this password - you'll need it to decrypt the file later.
              </p>
              <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg mb-3">
                <p className="text-xs font-semibold text-yellow-400 mb-2 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  SAVE THIS PASSWORD NOW - IT CANNOT BE RECOVERED!
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-sm bg-black/30 text-cyan-300 px-3 py-2 rounded break-all font-mono">
                    {generatedPassword}
                  </code>
                  <button
                    onClick={() => copyPassword(generatedPassword)}
                    className="p-2 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded-lg transition"
                    title="Copy password"
                  >
                    {copied ? <Check className="w-5 h-5 text-green-400" /> : <Copy className="w-5 h-5 text-cyan-400" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                setShowPasswordModal(false);
                setGeneratedPassword('');
                setCopied(false);
              }}
              className="w-full px-4 py-3 bg-cyan-500 hover:bg-cyan-600 text-white font-semibold rounded-lg transition"
            >
              I've Saved My Password
            </button>
          </div>
        </div>
      )}

      {/* Download Password Modal */}
      {showPasswordModal && modalMode === 'download' && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-cyan-500/30 rounded-lg max-w-md w-full p-6 shadow-2xl animate-scale-in">
            <div className="flex items-center gap-3 mb-4">
              <Key className="w-6 h-6 text-cyan-400" />
              <h3 className="text-xl font-bold text-white">Enter Decryption Password</h3>
            </div>
            
            <p className="text-sm text-gray-400 mb-4">
              Enter the password that was generated when this file was uploaded.
            </p>

            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 text-white rounded-lg mb-4 focus:ring-2 focus:ring-cyan-500 focus:border-transparent placeholder-gray-500"
              onKeyPress={(e) => {
                if (e.key === 'Enter' && password) {
                  handleEncryptedDownload();
                }
              }}
            />

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowPasswordModal(false);
                  setPassword('');
                }}
                className="flex-1 px-4 py-3 border border-slate-600 text-gray-300 rounded-lg hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleEncryptedDownload}
                disabled={!password}
                className="flex-1 px-4 py-3 bg-cyan-500 hover:bg-cyan-600 text-white font-semibold rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Decrypt & Download
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 border border-red-500/30 rounded-lg max-w-md w-full p-6 shadow-2xl animate-scale-in">
            <div className="flex items-center gap-3 mb-4">
              <Trash2 className="w-6 h-6 text-red-400" />
              <h3 className="text-xl font-bold text-white">Delete Encrypted File</h3>
            </div>
            
            <div className="mb-4">
              <p className="text-sm text-gray-400 mb-2">
                To delete this encrypted file, verify your identity by entering the encryption password.
              </p>
              <p className="text-sm font-semibold text-white mb-3">
                File: {deleteFileName.replace(/^\d+-/, '').replace('.encrypted', '')}
              </p>
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg mb-3">
                <p className="text-xs font-semibold text-red-400 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  This action cannot be undone!
                </p>
              </div>
            </div>

            <input
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter password to confirm deletion"
              className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 text-white rounded-lg mb-4 focus:ring-2 focus:ring-red-500 focus:border-transparent placeholder-gray-500"
              onKeyPress={(e) => {
                if (e.key === 'Enter' && deletePassword) {
                  handleSecureDelete();
                }
              }}
            />

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeletePassword('');
                  setDeleteFileName('');
                }}
                className="flex-1 px-4 py-3 border border-slate-600 text-gray-300 rounded-lg hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSecureDelete}
                disabled={!deletePassword || deleting}
                className="flex-1 px-4 py-3 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deleting ? 'Deleting...' : 'Delete File'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scale-in {
          from { transform: scale(0.95); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .animate-fade-in {
          animation: fade-in 0.2s ease-out;
        }
        .animate-scale-in {
          animation: scale-in 0.2s ease-out;
        }
      `}</style>
    </div>
  );
}