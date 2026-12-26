VigilantAI – AI-Powered Elderly Monitoring and Fall Detection System

Project Overview

VigilantAI is an AI-powered elderly monitoring system designed to improve elderly safety through real-time human posture recognition and fall detection.

The system uses computer vision and artificial intelligence to monitor human body movements, recognize different postures, identify possible falls, and generate instant alerts.

It aims to provide continuous monitoring and help caregivers respond quickly when a possible fall incident occurs.

Objectives

- Improve elderly safety through intelligent monitoring.
- Recognize human postures in real time.
- Detect possible falls using body movement analysis.
- Reduce false alerts through temporal confirmation.
- Maintain activity records for monitoring purposes.

Key Features

1. Real-Time Camera Monitoring

- Accesses the webcam for continuous monitoring.
- Displays live video.
- Tracks human body landmarks.
- Provides real-time monitoring controls.

2. Human Posture Recognition

Identifies four major human postures:

- Standing: Recognizes an upright body position.
- Sitting: Identifies a seated posture.
- Walking: Tracks movement across consecutive frames.
- Lying Down: Recognizes a horizontal body position.

3. Intelligent Fall Detection

- Analyzes sudden body position changes.
- Tracks hip and shoulder movements.
- Identifies transitions from upright to horizontal positions.
- Uses multiple-frame confirmation to reduce false detections.

4. Alert System

- Generates alerts for possible fall incidents.
- Displays incident timestamps.
- Provides alert acknowledgement.
- Maintains an alert history.

5. Monitoring Dashboard

- Displays current monitoring status.
- Shows detected posture.
- Displays incident statistics.
- Provides recent activity information.

6. Activity History

- Records posture transitions.
- Stores possible fall incidents.
- Maintains timestamps.
- Allows users to review previous activity.

Technology Stack

Technology| Purpose
React.js| Frontend development
TypeScript| Application logic
MediaPipe| Human pose landmark detection
OpenCV.js| Image processing
Gemini API| AI-generated incident summaries
HTML5 & CSS3| Structure and styling
WebRTC| Webcam access
LocalStorage| Activity history storage

System Workflow

1. The webcam captures live video.
2. MediaPipe identifies human body landmarks.
3. The system analyzes body posture and movement.
4. The posture classification algorithm identifies the current posture.
5. Temporal analysis checks for possible fall events.
6. If a possible fall is detected, the alert system generates a warning.
7. The incident is recorded in the activity history.

Fall Detection Logic

VigilantAI uses body landmark measurements and movement analysis to identify possible falls.

Important parameters include:

- Shoulder and hip coordinates.
- Torso orientation.
- Knee angles.
- Hip movement.
- Posture transitions.
- Landmark visibility and confidence.

Multiple consecutive frames are analyzed to improve detection reliability and reduce false alerts.

Privacy and Safety

- Camera access requires user permission.
- Video processing is performed locally in the browser.
- Camera footage is not uploaded by default.
- Incident summaries use event metadata rather than raw video by default.

Note: VigilantAI is an educational monitoring prototype and is not a certified medical or emergency response system.

Future Enhancements

- Caregiver mobile application.
- SMS and email emergency notifications.
- Cloud-based monitoring and storage.
- Multiple-person monitoring.
- Improved fall detection accuracy.
- Long-term activity analysis.

Project Information

Project Name: VigilantAI

Category: Artificial Intelligence, Computer Vision and Healthcare Technology

Primary Goal: Improving elderly safety through real-time intelligent monitoring and possible fall detection.
