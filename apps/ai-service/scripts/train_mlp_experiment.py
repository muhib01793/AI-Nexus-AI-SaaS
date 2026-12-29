"""Optional PyTorch comparison experiment on synthetic development data.

Install with `pip install -e '.[deep-learning]'` from apps/ai-service.
Synthetic results are only a code-path check and must not be interpreted as business model quality.
"""
from pathlib import Path
import json
import numpy as np
import torch
from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from torch import nn

torch.manual_seed(42)
np.random.seed(42)
x, y = make_classification(n_samples=2000, n_features=20, n_informative=12, random_state=42, weights=[.65,.35])
x_train,x_test,y_train,y_test=train_test_split(x,y,test_size=.25,random_state=42,stratify=y)
scaler=StandardScaler();x_train=scaler.fit_transform(x_train).astype('float32');x_test=scaler.transform(x_test).astype('float32')
base=LogisticRegression(max_iter=2000,random_state=42).fit(x_train,y_train)
class Net(nn.Module):
    def __init__(self):
        super().__init__();self.layers=nn.Sequential(nn.Linear(20,32),nn.ReLU(),nn.Dropout(.15),nn.Linear(32,1))
    def forward(self,value):return self.layers(value).squeeze(-1)
net=Net();optimizer=torch.optim.AdamW(net.parameters(),lr=.003);loss_fn=nn.BCEWithLogitsLoss()
tx=torch.tensor(x_train);ty=torch.tensor(y_train,dtype=torch.float32)
for epoch in range(30):
    net.train();optimizer.zero_grad();loss=loss_fn(net(tx),ty);loss.backward();optimizer.step()
net.eval()
with torch.no_grad(): probs=torch.sigmoid(net(torch.tensor(x_test))).numpy()
pred=(probs>=.5).astype(int)
def metrics(actual,predicted,probabilities):return {"accuracy":float(accuracy_score(actual,predicted)),"precision":float(precision_score(actual,predicted,zero_division=0)),"recall":float(recall_score(actual,predicted,zero_division=0)),"f1":float(f1_score(actual,predicted,zero_division=0)),"rocAuc":float(roc_auc_score(actual,probabilities))}
out=Path('artifacts');out.mkdir(exist_ok=True);torch.save({"state_dict":net.state_dict(),"input_features":20,"seed":42},out/'synthetic_mlp.pt')
report={"data":"synthetic make_classification, 2000 rows","split":"stratified 75/25, seed 42","baseline":"LogisticRegression","baseline_metrics":metrics(y_test,base.predict(x_test),base.predict_proba(x_test)[:,1]),"mlp":"2-layer PyTorch MLP, 30 epochs","mlp_metrics":metrics(y_test,pred,probs),"artifact":"artifacts/synthetic_mlp.pt","limitation":"Synthetic development data only; not evidence of business prediction quality."}
(out/'synthetic_mlp_metrics.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
