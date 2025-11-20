// App.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import Sound, { RecordBackType } from 'react-native-nitro-sound';

const API_URL = 'http://192.168.10.90:8000/upload'; 

const App = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [recordTime, setRecordTime] = useState('00:00');
  const [audioPath, setAudioPath] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [apiResponse, setApiResponse] = useState<any>(null);
  const [serverStatus, setServerStatus] = useState<string>('Not tested');

  useEffect(() => {
    const init = async () => {
      await requestAudioPermission();
    };
    init();
    
    return () => {
      // Cleanup
      Sound.removeRecordBackListener();
    };
  }, []);

  const requestAudioPermission = async () => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Audio Recording Permission',
            message: 'This app needs access to your microphone to record audio.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('Permission Denied', 'Audio recording permission is required.');
          return false;
        }
        return true;
      } catch (err) {
        console.warn(err);
        return false;
      }
    }
    return true;
  };

  const startRecording = async () => {
    try {
      const hasPermission = await requestAudioPermission();
      if (!hasPermission) return;

      setApiResponse(null);
      setRecordSecs(0);
      setRecordTime('00:00');

      // Set up recording progress listener
      Sound.addRecordBackListener((e: RecordBackType) => {
        console.log('Recording progress:', e.currentPosition);
        setRecordSecs(e.currentPosition);
        setRecordTime(Sound.mmssss(Math.floor(e.currentPosition)));
      });

      const result = await Sound.startRecorder();
      console.log('Recording started:', result);
      
      setAudioPath(result);
      setIsRecording(true);
    } catch (error) {
      console.error('Failed to start recording:', error);
      Alert.alert('Error', 'Failed to start recording. Please try again.');
    }
  };

  const stopRecording = async () => {
    try {
      const result = await Sound.stopRecorder();
      Sound.removeRecordBackListener();
      
      console.log('Recording stopped:', result);
      setAudioPath(result);
      setIsRecording(false);
      
      Alert.alert(
        'Recording Saved',
        `Duration: ${recordTime}\nReady to upload?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Upload', onPress: uploadAudio },
        ]
      );
    } catch (error) {
      console.error('Failed to stop recording:', error);
      Alert.alert('Error', 'Failed to stop recording.');
    }
  };

  const uploadAudio = async () => {
    if (!audioPath) {
      Alert.alert('Error', 'No audio file to upload.');
      return;
    }

    setIsUploading(true);
    setApiResponse(null);

    try {
      // First test if server is reachable
      console.log('Testing server connection...');
      console.log('API URL:', API_URL);
      
      const testUrl = API_URL.replace('/upload', '/');
      try {
        const testResponse = await fetch(testUrl, {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
          },
        });
        console.log('Server test response:', testResponse.status);
      } catch (testError) {
        console.error('Server not reachable:', testError);
        throw new Error('Cannot reach server. Check:\n1. Server is running\n2. IP address is correct\n3. Both devices on same WiFi\n4. Firewall allows port 8000');
      }

      const data = new FormData();
      
      // Format URI correctly
      let fileUri = audioPath;
      if (Platform.OS === 'android') {
        if (!fileUri.startsWith('file://')) {
          fileUri = `file://${fileUri}`;
        }
      }
      
      console.log('Audio path:', audioPath);
      console.log('File URI:', fileUri);
      
      data.append('file', {
        uri: fileUri,
        name: 'note.wav',
        type: 'audio/wav',
      } as any);

      console.log('Uploading audio file...');

      const res = await fetch(API_URL, {
        method: 'POST',
        body: data,
        headers: {
          'Accept': 'application/json',
        },
      });

      console.log('Upload response status:', res.status);

      if (!res.ok) {
        const errorText = await res.text();
        console.error('Server error response:', errorText);
        throw new Error(`Server error: ${res.status}\n${errorText}`);
      }

      const json = await res.json();
      console.log('API Response:', json);
      
      setApiResponse(json);
      Alert.alert('Success', 'Audio uploaded and processed successfully!');
    } catch (error) {
      console.error('Upload failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      console.error('Full error:', errorMessage);
      
      Alert.alert(
        'Upload Failed',
        errorMessage,
        [{ text: 'OK' }]
      );
    } finally {
      setIsUploading(false);
    }
  };

  const pauseRecording = async () => {
    try {
      await Sound.pauseRecorder();
      console.log('Recording paused');
    } catch (error) {
      console.error('Failed to pause recording:', error);
    }
  };

  const resumeRecording = async () => {
    try {
      await Sound.resumeRecorder();
      console.log('Recording resumed');
    } catch (error) {
      console.error('Failed to resume recording:', error);
    }
  };

  const testServerConnection = async () => {
    try {
      setServerStatus('Testing...');
      const testUrl = API_URL.replace('/upload', '/');
      console.log('Testing server at:', testUrl);
      
      const response = await fetch(testUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      
      const data = await response.json();
      console.log('Server response:', data);
      
      setServerStatus('✅ Connected!');
      Alert.alert('Success', `Server is reachable!\n\nResponse: ${JSON.stringify(data)}`);
    } catch (error) {
      console.error('Server test failed:', error);
      setServerStatus('❌ Failed');
      Alert.alert(
        'Connection Failed',
        `Cannot reach server at:\n${API_URL}\n\nCheck:\n• Server is running\n• IP address is correct\n• Same WiFi network\n• Firewall settings`
      );
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>AI Voice Note Recorder</Text>

      {/* Server Connection Test */}
      <View style={styles.serverTestSection}>
        <Text style={styles.serverTestLabel}>
          Server Status: <Text style={styles.serverStatus}>{serverStatus}</Text>
        </Text>
        <TouchableOpacity
          style={styles.testButton}
          onPress={testServerConnection}
        >
          <Text style={styles.testButtonText}>🔌 Test Connection</Text>
        </TouchableOpacity>
        <Text style={styles.apiUrlText}>{API_URL}</Text>
      </View>

      <View style={styles.recordingSection}>
        {isRecording && (
          <View style={styles.recordingIndicator}>
            <View style={styles.recordingDot} />
            <Text style={styles.recordingText}>Recording... {recordTime}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.recordButton,
            isRecording && styles.recordButtonActive,
          ]}
          onPress={isRecording ? stopRecording : startRecording}
          disabled={isUploading}
        >
          <Text style={styles.recordButtonText}>
            {isRecording ? '⏹ Stop Recording' : '🎤 Start Recording'}
          </Text>
        </TouchableOpacity>

        {isRecording && (
          <View style={styles.controlButtons}>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={pauseRecording}
            >
              <Text style={styles.secondaryButtonText}>⏸ Pause</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={resumeRecording}
            >
              <Text style={styles.secondaryButtonText}>▶️ Resume</Text>
            </TouchableOpacity>
          </View>
        )}

        {audioPath && !isRecording && (
          <View style={styles.uploadSection}>
            <Text style={styles.durationText}>
              Recorded: {recordTime}
            </Text>
            <TouchableOpacity
              style={styles.uploadButton}
              onPress={uploadAudio}
              disabled={isUploading}
            >
              {isUploading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.uploadButtonText}>📤 Upload to AI</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>

      {apiResponse && (
        <ScrollView style={styles.responseContainer}>
          <Text style={styles.responseTitle}>AI Response:</Text>
          <View style={styles.responseBox}>
            <Text style={styles.responseText}>
              {JSON.stringify(apiResponse, null, 2)}
            </Text>
          </View>
        </ScrollView>
      )}

      {!apiResponse && !isRecording && !audioPath && (
        <View style={styles.instructionsContainer}>
          <Text style={styles.instructionsTitle}>How to use:</Text>
          <Text style={styles.instructionsText}>
            1. Tap "Start Recording" to begin{'\n'}
            2. Speak your voice note clearly{'\n'}
            3. Use Pause/Resume if needed{'\n'}
            4. Tap "Stop Recording" when finished{'\n'}
            5. Tap "Upload to AI" to send{'\n'}
            6. View AI response below
          </Text>
          <Text style={styles.noteText}>
            ⚠️ Update API_URL in the code with your server IP address
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
    paddingTop: 60,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 20,
  },
  serverTestSection: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  serverTestLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  serverStatus: {
    fontWeight: 'bold',
    color: '#007AFF',
  },
  testButton: {
    backgroundColor: '#5856D6',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  testButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  apiUrlText: {
    fontSize: 11,
    color: '#999',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  recordingSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  recordingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 25,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  recordingDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#ff3b30',
    marginRight: 10,
    opacity: 1,
  },
  recordingText: {
    fontSize: 18,
    color: '#ff3b30',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  recordButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 40,
    paddingVertical: 20,
    borderRadius: 50,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    minWidth: 220,
    alignItems: 'center',
  },
  recordButtonActive: {
    backgroundColor: '#ff3b30',
  },
  recordButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  controlButtons: {
    flexDirection: 'row',
    marginTop: 15,
    gap: 10,
  },
  secondaryButton: {
    backgroundColor: '#8E8E93',
    paddingHorizontal: 25,
    paddingVertical: 12,
    borderRadius: 20,
  },
  secondaryButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  uploadSection: {
    marginTop: 20,
    alignItems: 'center',
  },
  durationText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 10,
    fontWeight: '500',
  },
  uploadButton: {
    backgroundColor: '#34C759',
    paddingHorizontal: 40,
    paddingVertical: 15,
    borderRadius: 25,
    minWidth: 200,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  uploadButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  responseContainer: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  responseTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  responseBox: {
    backgroundColor: '#f8f9fa',
    padding: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  responseText: {
    fontSize: 14,
    color: '#333',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    lineHeight: 20,
  },
  instructionsContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 25,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  instructionsTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  instructionsText: {
    fontSize: 15,
    color: '#666',
    lineHeight: 26,
    marginBottom: 20,
  },
  noteText: {
    fontSize: 13,
    color: '#ff9500',
    fontStyle: 'italic',
    backgroundColor: '#fff9e6',
    padding: 10,
    borderRadius: 6,
  },
});

export default App;