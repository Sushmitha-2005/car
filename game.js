// Motion Racer - Hand Tracking Driving Game
// Main Game Logic

class MotionRacer {
    constructor() {
        // Canvas and context
        this.gameCanvas = document.getElementById('gameCanvas');
        this.gameCtx = this.gameCanvas.getContext('2d');
        this.trackingCanvas = document.getElementById('trackingCanvas');
        this.trackingCtx = this.trackingCanvas.getContext('2d');
        
        // Video elements
        this.video = document.getElementById('webcam');
        
        // UI Elements
        this.scoreValue = document.getElementById('scoreValue');
        this.levelValue = document.getElementById('levelValue');
        this.speedValue = document.getElementById('speedValue');
        this.startScreen = document.getElementById('startScreen');
        this.gameOverScreen = document.getElementById('gameOverScreen');
        this.levelUpNotification = document.getElementById('levelUpNotification');
        this.statusDot = document.getElementById('statusDot');
        this.trackingStatus = document.getElementById('trackingStatus');
        this.wristIndicator = document.getElementById('wristIndicator');
        
        // Game state
        this.isRunning = false;
        this.isPaused = false;
        this.score = 0;
        this.level = 1;
        this.speed = 0;
        this.baseSpeed = 5;
        
        // Vehicle state
        this.carX = 0;
        this.carY = 0;
        this.carWidth = 50;
        this.carHeight = 80;
        this.targetX = 0;
        
        // Wrist tracking
        this.wristX = 0.5;
        this.wristY = 0.5;
        this.isTracking = false;
        this.calibrationOffset = 0;
        
        // Road and obstacles
        this.roadSegments = [];
        this.obstacles = [];
        this.roadWidth = 0;
        this.laneCount = 3;
        
        // Animation
        this.lastTime = 0;
        this.roadOffset = 0;
        
        // Audio
        this.audioContext = null;
        this.engineOscillator = null;
        this.engineGain = null;
        
        // Level progression
        this.scoreForNextLevel = 500;
        this.obstacleSpawnRate = 2000;
        this.lastObstacleSpawn = 0;
        
        // Camera stream
        this.stream = null;
        
        // Initialize
        this.init();
    }
    
    init() {
        // Set canvas sizes
        this.resizeCanvases();
        window.addEventListener('resize', () => this.resizeCanvases());
        
        // Button events
        document.getElementById('startBtn').addEventListener('click', () => this.startGame());
        document.getElementById('restartBtn').addEventListener('click', () => this.restartGame());
        
        // Initialize camera first
        this.initCamera();
    }
    
    resizeCanvases() {
        const gameSection = document.querySelector('.game-section');
        const rect = gameSection.getBoundingClientRect();
        
        this.gameCanvas.width = rect.width;
        this.gameCanvas.height = rect.height;
        
        this.trackingCanvas.width = 320;
        this.trackingCanvas.height = 240;
        
        // Reset car position
        this.carY = this.gameCanvas.height - 120;
        this.carX = this.gameCanvas.width / 2;
        this.targetX = this.carX;
        
        this.roadWidth = this.gameCanvas.width * 0.8;
    }
    
    async initCamera() {
        this.updateTrackingStatus(false, 'Requesting camera...');
        
        try {
            // Request camera access
            this.stream = await navigator.mediaDevices.getUserMedia({
                video: { 
                    width: { ideal: 320 },
                    height: { ideal: 240 },
                    facingMode: 'user'
                }
            });
            
            // Set video source
            this.video.srcObject = this.stream;
            await this.video.play();
            
            // Initialize MediaPipe after camera is ready
            this.updateTrackingStatus(false, 'Loading hand tracking...');
            await this.initMediaPipe();
            
        } catch (error) {
            console.error('Camera error:', error);
            this.updateTrackingStatus(false, 'Camera denied - check permissions');
        }
    }
    
    async initMediaPipe() {
        try {
            this.hands = new Hands({
                locateFile: (file) => {
                    return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
                }
            });
            
            this.hands.setOptions({
                maxNumHands: 1,
                modelComplexity: 1,
                minDetectionConfidence: 0.7,
                minTrackingConfidence: 0.5
            });
            
            this.hands.onResults((results) => this.onHandResults(results));
            
            // Start processing video frames
            this.processFrame();
            
        } catch (error) {
            console.error('MediaPipe initialization error:', error);
            this.updateTrackingStatus(false, 'Tracking failed to load');
        }
    }
    
    async processFrame() {
        if (!this.video.videoWidth) {
            requestAnimationFrame(() => this.processFrame());
            return;
        }
        
        await this.hands.send({ image: this.video });
        
        // Continue processing
        if (this.stream) {
            requestAnimationFrame(() => this.processFrame());
        }
    }
    
    onHandResults(results) {
        // Clear tracking canvas
        this.trackingCtx.clearRect(0, 0, this.trackingCanvas.width, this.trackingCanvas.height);
        
        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0];
            
            // Draw hand landmarks
            this.drawHandLandmarks(landmarks);
            
            // Get wrist position (landmark 0)
            const wrist = landmarks[0];
            this.wristX = wrist.x;
            this.wristY = wrist.y;
            this.isTracking = true;
            
            // Update wrist indicator
            this.wristIndicator.style.left = `${(1 - wrist.x) * 100}%`;
            this.wristIndicator.style.top = `${wrist.y * 100}%`;
            this.wristIndicator.classList.add('active');
            
            // Update tracking status
            if (!this.statusDot.classList.contains('active')) {
                this.updateTrackingStatus(true, 'Tracking active');
            }
            
            // Calculate target X based on wrist position
            this.updateCarPosition();
            
        } else {
            this.isTracking = false;
            this.wristIndicator.classList.remove('active');
        }
    }
    
    drawHandLandmarks(landmarks) {
        this.trackingCtx.fillStyle = 'rgba(0, 240, 255, 0.5)';
        this.trackingCtx.strokeStyle = '#00f0ff';
        this.trackingCtx.lineWidth = 2;
        
        // Draw connections
        const connections = [
            [0, 1], [1, 2], [2, 3], [3, 4],
            [0, 5], [5, 6], [6, 7], [7, 8],
            [0, 9], [9, 10], [10, 11], [11, 12],
            [0, 13], [13, 14], [14, 15], [15, 16],
            [0, 17], [17, 18], [18, 19], [19, 20],
            [5, 9], [9, 13], [13, 17]
        ];
        
        this.trackingCtx.beginPath();
        connections.forEach(([i, j]) => {
            const p1 = landmarks[i];
            const p2 = landmarks[j];
            this.trackingCtx.moveTo((1 - p1.x) * this.trackingCanvas.width, p1.y * this.trackingCanvas.height);
            this.trackingCtx.lineTo((1 - p2.x) * this.trackingCanvas.width, p2.y * this.trackingCanvas.height);
        });
        this.trackingCtx.stroke();
        
        // Draw landmarks
        landmarks.forEach((landmark, index) => {
            const x = (1 - landmark.x) * this.trackingCanvas.width;
            const y = landmark.y * this.trackingCanvas.height;
            
            this.trackingCtx.beginPath();
            this.trackingCtx.arc(x, y, index === 0 ? 8 : 4, 0, Math.PI * 2);
            this.trackingCtx.fill();
        });
    }
    
    updateCarPosition() {
        const roadLeft = (this.gameCanvas.width - this.roadWidth) / 2;
        const roadRight = roadLeft + this.roadWidth;
        
        const newTargetX = roadLeft + (1 - this.wristX) * this.roadWidth;
        
        this.targetX = Math.max(roadLeft + this.carWidth / 2, 
                        Math.min(roadRight - this.carWidth / 2, newTargetX));
    }
    
    updateTrackingStatus(active, message) {
        if (active) {
            this.statusDot.classList.add('active');
        } else {
            this.statusDot.classList.remove('active');
        }
        this.trackingStatus.textContent = message;
    }
    
    startGame() {
        this.startScreen.classList.add('hidden');
        this.isRunning = true;
        this.score = 0;
        this.level = 1;
        this.speed = this.baseSpeed;
        this.obstacles = [];
        this.roadSegments = [];
        this.carX = this.gameCanvas.width / 2;
        this.targetX = this.carX;
        
        this.initAudio();
        
        this.lastTime = performance.now();
        requestAnimationFrame((time) => this.gameLoop(time));
        
        this.updateHUD();
    }
    
    restartGame() {
        this.gameOverScreen.classList.add('hidden');
        this.startGame();
    }
    
    initAudio() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            
            this.engineOscillator = this.audioContext.createOscillator();
            this.engineGain = this.audioContext.createGain();
            
            this.engineOscillator.type = 'sawtooth';
            this.engineOscillator.frequency.value = 80;
            this.engineGain.gain.value = 0;
            
            const filter = this.audioContext.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 200;
            
            this.engineOscillator.connect(filter);
            filter.connect(this.engineGain);
            this.engineGain.connect(this.audioContext.destination);
            
            this.engineOscillator.start();
            
        } catch (e) {
            console.log('Audio not available');
        }
    }
    
    updateEngineSound() {
        if (this.engineGain && this.audioContext) {
            const freq = 60 + (this.speed * 5);
            this.engineOscillator.frequency.setTargetAtTime(freq, this.audioContext.currentTime, 0.1);
            
            const targetGain = this.isRunning ? 0.15 : 0;
            this.engineGain.gain.setTargetAtTime(targetGain, this.audioContext.currentTime, 0.1);
        }
    }
    
    playCollisionSound() {
        if (!this.audioContext) return;
        
        const osc = this.audioContext.createOscillator();
        const gain = this.audioContext.createGain();
        
        osc.type = 'square';
        osc.frequency.value = 150;
        osc.frequency.exponentialRampToValueAtTime(50, this.audioContext.currentTime + 0.3);
        
        gain.gain.value = 0.3;
        gain.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
        
        osc.connect(gain);
        gain.connect(this.audioContext.destination);
        
        osc.start();
        osc.stop(this.audioContext.currentTime + 0.3);
    }
    
    playLevelUpSound() {
        if (!this.audioContext) return;
        
        const notes = [523.25, 659.25, 783.99, 1046.50];
        
        notes.forEach((freq, i) => {
            const osc = this.audioContext.createOscillator();
            const gain = this.audioContext.createGain();
            
            osc.type = 'sine';
            osc.frequency.value = freq;
            
            gain.gain.value = 0;
            gain.gain.setTargetAtTime(0.2, this.audioContext.currentTime + i * 0.15, 0.05);
            gain.gain.setTargetAtTime(0, this.audioContext.currentTime + i * 0.15 + 0.3, 0.1);
            
            osc.connect(gain);
            gain.connect(this.audioContext.destination);
            
            osc.start(this.audioContext.currentTime + i * 0.15);
            osc.stop(this.audioContext.currentTime + i * 0.15 + 0.5);
        });
    }
    
    gameLoop(currentTime) {
        if (!this.isRunning) return;
        
        const deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;
        
        this.update(deltaTime);
        this.render();
        
        if (this.isRunning) {
            requestAnimationFrame((time) => this.gameLoop(time));
        }
    }
    
    update(deltaTime) {
        const smoothing = 0.15;
        this.carX += (this.targetX - this.carX) * smoothing;
        
        this.roadOffset += this.speed;
        if (this.roadOffset > 80) {
            this.roadOffset = 0;
        }
        
        this.spawnObstacles();
        this.updateObstacles();
        this.checkCollisions();
        
        this.score += Math.floor(this.speed * 0.1);
        
        if (this.score >= this.scoreForNextLevel) {
            this.levelUp();
        }
        
        this.updateEngineSound();
        this.updateHUD();
    }
    
    spawnObstacles() {
        const now = Date.now();
        const spawnRate = Math.max(800, this.obstacleSpawnRate - (this.level - 1) * 200);
        
        if (now - this.lastObstacleSpawn > spawnRate) {
            const roadLeft = (this.gameCanvas.width - this.roadWidth) / 2;
            const laneWidth = this.roadWidth / this.laneCount;
            const lane = Math.floor(Math.random() * this.laneCount);
            
            const obstacle = {
                x: roadLeft + lane * laneWidth + laneWidth / 2,
                y: -50,
                width: 40,
                height: 40,
                type: Math.random() > 0.5 ? 'car' : 'barrier',
                speed: this.speed * 0.5
            };
            
            this.obstacles.push(obstacle);
            this.lastObstacleSpawn = now;
        }
    }
    
    updateObstacles() {
        const roadBottom = this.gameCanvas.height;
        
        this.obstacles.forEach((obstacle, index) => {
            obstacle.y += this.speed;
            
            if (obstacle.y > roadBottom + 50) {
                this.obstacles.splice(index, 1);
            }
        });
    }
    
    checkCollisions() {
        const carLeft = this.carX - this.carWidth / 2 + 10;
        const carRight = this.carX + this.carWidth / 2 - 10;
        const carTop = this.carY + 10;
        const carBottom = this.carY + this.carHeight - 10;
        
        for (const obstacle of this.obstacles) {
            const obsLeft = obstacle.x - obstacle.width / 2;
            const obsRight = obstacle.x + obstacle.width / 2;
            const obsTop = obstacle.y;
            const obsBottom = obstacle.y + obstacle.height;
            
            if (carLeft < obsRight && carRight > obsLeft &&
                carTop < obsBottom && carBottom > obsTop) {
                this.gameOver();
                return;
            }
        }
    }
    
    gameOver() {
        this.isRunning = false;
        this.playCollisionSound();
        
        if (this.engineGain) {
            this.engineGain.gain.setTargetAtTime(0, this.audioContext.currentTime, 0.1);
        }
        
        document.getElementById('finalScore').textContent = this.score;
        document.getElementById('finalLevel').textContent = this.level;
        this.gameOverScreen.classList.remove('hidden');
    }
    
    levelUp() {
        this.level++;
        this.scoreForNextLevel = Math.floor(this.scoreForNextLevel * 1.5);
        this.speed = this.baseSpeed + (this.level - 1) * 2;
        
        this.levelUpNotification.classList.add('show');
        this.playLevelUpSound();
        
        setTimeout(() => {
            this.levelUpNotification.classList.remove('show');
        }, 2000);
    }
    
    updateHUD() {
        this.scoreValue.textContent = this.score;
        this.levelValue.textContent = this.level;
        this.speedValue.textContent = Math.floor(this.speed * 10);
    }
    
    render() {
        this.gameCtx.fillStyle = '#1a1a2e';
        this.gameCtx.fillRect(0, 0, this.gameCanvas.width, this.gameCanvas.height);
        
        this.drawRoad();
        this.drawObstacles();
        this.drawCar();
    }
    
    drawRoad() {
        const roadLeft = (this.gameCanvas.width - this.roadWidth) / 2;
        
        this.gameCtx.fillStyle = '#2a2a3e';
        this.gameCtx.fillRect(roadLeft, 0, this.roadWidth, this.gameCanvas.height);
        
        this.gameCtx.strokeStyle = '#00f0ff';
        this.gameCtx.lineWidth = 3;
        this.gameCtx.beginPath();
        this.gameCtx.moveTo(roadLeft, 0);
        this.gameCtx.lineTo(roadLeft, this.gameCanvas.height);
        this.gameCtx.moveTo(roadLeft + this.roadWidth, 0);
        this.gameCtx.lineTo(roadLeft + this.roadWidth, this.gameCanvas.height);
        this.gameCtx.stroke();
        
        this.gameCtx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        this.gameCtx.lineWidth = 2;
        this.gameCtx.setLineDash([40, 40]);
        this.gameCtx.lineDashOffset = -this.roadOffset;
        
        const laneWidth = this.roadWidth / this.laneCount;
        for (let i = 1; i < this.laneCount; i++) {
            const x = roadLeft + i * laneWidth;
            this.gameCtx.beginPath();
            this.gameCtx.moveTo(x, 0);
            this.gameCtx.lineTo(x, this.gameCanvas.height);
            this.gameCtx.stroke();
        }
        
        this.gameCtx.setLineDash([]);
    }
    
    drawObstacles() {
        this.obstacles.forEach(obstacle => {
            if (obstacle.type === 'car') {
                this.gameCtx.fillStyle = '#ff4444';
                this.gameCtx.fillRect(
                    obstacle.x - obstacle.width / 2,
                    obstacle.y,
                    obstacle.width,
                    obstacle.height
                );
                
                this.gameCtx.fillStyle = '#ffaa00';
                this.gameCtx.fillRect(
                    obstacle.x - obstacle.width / 2 + 5,
                    obstacle.y + 5,
                    10,
                    8
                );
                this.gameCtx.fillRect(
                    obstacle.x + obstacle.width / 2 - 15,
                    obstacle.y + 5,
                    10,
                    8
                );
                
            } else {
                this.gameCtx.fillStyle = '#ff8800';
                this.gameCtx.fillRect(
                    obstacle.x - obstacle.width / 2,
                    obstacle.y,
                    obstacle.width,
                    obstacle.height
                );
                
                this.gameCtx.fillStyle = '#000';
                this.gameCtx.fillRect(
                    obstacle.x - obstacle.width / 2,
                    obstacle.y + 15,
                    obstacle.width,
                    10
                );
            }
        });
    }
    
    drawCar() {
        const x = this.carX - this.carWidth / 2;
        const y = this.carY;
        
        const gradient = this.gameCtx.createLinearGradient(x, y, x + this.carWidth, y);
        gradient.addColorStop(0, '#00aaff');
        gradient.addColorStop(0.5, '#00ddff');
        gradient.addColorStop(1, '#00aaff');
        
        this.gameCtx.fillStyle = gradient;
        this.gameCtx.beginPath();
        this.gameCtx.roundRect(x, y, this.carWidth, this.carHeight, 8);
        this.gameCtx.fill();
        
        this.gameCtx.strokeStyle = '#00ffff';
        this.gameCtx.lineWidth = 2;
        this.gameCtx.stroke();
        
        this.gameCtx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        this.gameCtx.fillRect(x + 5, y + 15, this.carWidth - 10, 20);
        this.gameCtx.fillRect(x + 8, y + 50, this.carWidth - 16, 15);
        
        this.gameCtx.fillStyle = '#ffff00';
        this.gameCtx.shadowColor = '#ffff00';
        this.gameCtx.shadowBlur = 10;
        this.gameCtx.fillRect(x + 5, y + 2, 10, 5);
        this.gameCtx.fillRect(x + this.carWidth - 15, y + 2, 10, 5);
        this.gameCtx.shadowBlur = 0;
        
        this.gameCtx.fillStyle = '#ff0000';
        this.gameCtx.fillRect(x + 5, y + this.carHeight - 5, 10, 5);
        this.gameCtx.fillRect(x + this.carWidth - 15, y + this.carHeight - 5, 10, 5);
        
        this.gameCtx.fillStyle = '#333';
        this.gameCtx.fillRect(x - 3, y + 10, 5, 15);
        this.gameCtx.fillRect(x + this.carWidth - 2, y + 10, 5, 15);
        this.gameCtx.fillRect(x - 3, y + this.carHeight - 25, 5, 15);
        this.gameCtx.fillRect(x + this.carWidth - 2, y + this.carHeight - 25, 5, 15);
    }
}

// Initialize game when DOM is ready
let game;
document.addEventListener('DOMContentLoaded', () => {
    game = new MotionRacer();
});
